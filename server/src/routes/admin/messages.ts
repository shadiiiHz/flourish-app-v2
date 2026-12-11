import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/asyncHandler.js";
import { parsePagination, paginatedResult } from "../../lib/pagination.js";
import { createBirthdayDiscountCode, isInBirthdayDiscountWindow } from "../../lib/birthdayDiscount.js";

export const adminMessagesRouter = Router();

adminMessagesRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    const pagination = parsePagination(req);
    const [items, total] = await prisma.$transaction([
      prisma.adminMessage.findMany({
        include: {
          customer: { select: { id: true, phone: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: pagination.skip,
        take: pagination.take,
      }),
      prisma.adminMessage.count(),
    ]);
    res.json(paginatedResult(items, total, pagination));
  }),
);

adminMessagesRouter.get(
  "/unread-count",
  asyncHandler(async (_req, res) => {
    const [count, latestNewOrder] = await Promise.all([
      prisma.adminMessage.count({ where: { isRead: false } }),
      prisma.adminMessage.findFirst({
        where: { isRead: false, type: "new_order" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      }),
    ]);
    // The newest unread new-order message's time lets the panel chime on a genuinely newer
    // order even when another message was read in the same poll window (a count wouldn't rise).
    res.json({ count, latestNewOrderAt: latestNewOrder?.createdAt.getTime() ?? null });
  }),
);

adminMessagesRouter.patch(
  "/:id/read",
  asyncHandler(async (req, res) => {
    const message = await prisma.adminMessage.update({
      where: { id: req.params.id },
      data: { isRead: true },
    });
    res.json(message);
  }),
);

const bulkDeleteSchema = z.object({ ids: z.array(z.string().min(1)).min(1) });

adminMessagesRouter.patch(
  "/read-bulk",
  asyncHandler(async (req, res) => {
    const parsed = bulkDeleteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "شناسه‌های نامعتبر" });
      return;
    }
    await prisma.adminMessage.updateMany({
      where: { id: { in: parsed.data.ids }, isRead: false },
      data: { isRead: true },
    });
    res.status(204).end();
  }),
);

adminMessagesRouter.delete(
  "/bulk",
  asyncHandler(async (req, res) => {
    const parsed = bulkDeleteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "شناسه‌های نامعتبر" });
      return;
    }
    await prisma.adminMessage.deleteMany({ where: { id: { in: parsed.data.ids } } });
    res.status(204).end();
  }),
);

adminMessagesRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const message = await prisma.adminMessage.findUnique({ where: { id: req.params.id } });
    if (!message) {
      res.status(404).json({ error: "پیام یافت نشد" });
      return;
    }
    await prisma.adminMessage.delete({ where: { id: req.params.id } });
    res.status(204).end();
  }),
);

const birthdayDiscountSchema = z.object({
  percent: z.number().int().min(1).max(100),
});

adminMessagesRouter.post(
  "/:id/birthday-discount",
  asyncHandler(async (req, res) => {
    const parsed = birthdayDiscountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "درصد تخفیف نامعتبر است" });
      return;
    }
    const message = await prisma.adminMessage.findUnique({ where: { id: req.params.id } });
    if (!message || message.type !== "birthday" || !message.customerId) {
      res.status(404).json({ error: "پیام یافت نشد" });
      return;
    }
    if (message.actionedAt) {
      res.status(409).json({ error: "برای این پیام قبلاً کد تخفیف ایجاد شده است" });
      return;
    }
    const customer = await prisma.customer.findUnique({ where: { id: message.customerId } });
    if (!customer?.birthDate) {
      res.status(400).json({ error: "تاریخ تولد مشتری ثبت نشده است" });
      return;
    }
    // Past the birthday, the code would expire at next year's birthday instead.
    if (!isInBirthdayDiscountWindow(customer.birthDate)) {
      res.status(400).json({ error: "روز تولد این مشتری گذشته است و دیگر نمی‌توان برایش کد تخفیف تولد ایجاد کرد" });
      return;
    }
    const discountCode = await createBirthdayDiscountCode(
      message.customerId,
      parsed.data.percent,
      message.id,
    );
    res.status(201).json(discountCode);
  }),
);
