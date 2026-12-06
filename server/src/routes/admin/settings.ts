import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { asyncHandler } from "../../lib/asyncHandler.js";
import { getSettings } from "../../lib/shipping.js";
import { isValidTimeString } from "../../lib/businessHours.js";
import { deleteUploadedFile } from "../../lib/uploads.js";

export const adminSettingsRouter = Router();

const timeString = z.string().refine(isValidTimeString, { message: "قالب ساعت باید HH:mm باشد" });

const settingsSchema = z.object({
  shippingCostUpTo5Km: z.number().int().nonnegative().optional(),
  shippingCostOver5Km: z.number().int().nonnegative().optional(),
  maxDeliveryRadiusKm: z.number().int().positive().optional(),
  siteClosed: z.boolean().optional(),
  businessHoursEnabled: z.boolean().optional(),
  businessHoursStart: timeString.optional(),
  businessHoursEnd: timeString.optional(),
  menuBannerImage: z.string().optional(),
  seasonalTheme: z.enum(["spring", "summer", "autumn", "winter"]).optional(),
  halloweenMode: z.boolean().optional(),
  yaldaMode: z.boolean().optional(),
  christmasMode: z.boolean().optional(),
  loyaltyTomanPerPoint: z.number().int().min(1).max(100_000_000).optional(),
});

adminSettingsRouter.get(
  "/",
  asyncHandler(async (_req, res) => {
    const settings = await getSettings();
    res.json(settings);
  }),
);

adminSettingsRouter.put(
  "/",
  asyncHandler(async (req, res) => {
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "اطلاعات تنظیمات نامعتبر است" });
      return;
    }
    const previous = await getSettings();
    const settings = await prisma.settings.upsert({
      where: { id: 1 },
      update: parsed.data,
      create: { id: 1, ...parsed.data },
    });
    if (
      parsed.data.menuBannerImage !== undefined &&
      previous.menuBannerImage &&
      previous.menuBannerImage !== settings.menuBannerImage
    ) {
      await deleteUploadedFile(previous.menuBannerImage);
    }
    res.json(settings);
  }),
);
