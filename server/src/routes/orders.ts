import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { asyncHandler } from "../lib/asyncHandler.js";
import { requireCustomerAuth } from "../middleware/requireCustomerAuth.js";
import { calculateShipping, getSettings } from "../lib/shipping.js";
import { isSiteOpen } from "../lib/businessHours.js";
import { requestZarinpalPayment, verifyZarinpalPayment } from "../lib/zarinpal.js";
import { TAX_RATE, getDiscountedPrice, getEffectiveDiscountPercent } from "../lib/pricing.js";
import { env } from "../lib/env.js";
import { redeemWallet, refundWalletHold } from "../lib/wallet.js";
import { sendPatternSms } from "../lib/sms.js";
import { notifyLoyaltyUpgrade } from "../lib/loyaltyUpgradeSms.js";
import { formatOrderNumber } from "../lib/orderNumber.js";
import { decrementStockForItems } from "../lib/stock.js";
import { stockGroupId, stockGroupInclude } from "../lib/stockGroups.js";
import { isPreorderableOnDate, weekdayNameFa } from "../lib/preorder.js";
import { resolveItemAddons, sumAddonPrices } from "../lib/addons.js";

/**
 * Notifies the admin phone over SMS once an order is actually paid — either
 * immediately (fully covered by wallet balance) or after the customer
 * completes payment at Zarinpal and is redirected back — never at order
 * creation, so an abandoned/failed gateway payment doesn't page the admin.
 * Best-effort only — a MeliPayamak failure (no credit, rejected number, etc.)
 * must never fail the request, so errors are just logged.
 */
async function notifyAdminOfNewOrder(order: {
  orderNumber: number;
  customerId: string | null;
  customerName: string | null;
  customerPhone: string;
}): Promise<void> {
  const formattedNumber = formatOrderNumber(order.orderNumber);

  // Lands in the admin inbox; the admin panel plays a sound when a new unread message shows up.
  try {
    await prisma.adminMessage.create({
      data: {
        type: "new_order",
        customerId: order.customerId,
        title: "سفارش جدید 🛍️",
        body: `سفارش ${formattedNumber} از طرف ${order.customerName || order.customerPhone} ثبت شد.`,
      },
    });
  } catch (err) {
    console.error("Failed to create admin inbox message for new order:", err);
  }

  if (!env.melipayamakApiKey || !env.melipayamakAdminOrderBodyId || !env.adminNotifyPhone) return;
  try {
    await sendPatternSms(env.adminNotifyPhone, env.melipayamakAdminOrderBodyId, [formattedNumber]);
  } catch (err) {
    console.error("Failed to notify admin of new order:", err);
  }
}

export const ordersRouter = Router();

const MAX_PREORDER_DAYS_AHEAD = 10;
const MIN_PREORDER_DAYS_AHEAD = 2;

const createOrderSchema = z
  .object({
    addressId: z.string().min(1).optional(),
    deliveryMethod: z.enum(["delivery", "pickup"]).optional().default("delivery"),
    customerName: z.string().optional(),
    note: z.string().optional(),
    orderType: z.enum(["instant", "preorder"]).optional().default("instant"),
    scheduledDate: z.string().optional(),
    scheduledTimeSlot: z.string().optional(),
    discountCode: z.string().trim().min(1).optional(),
    useWallet: z.boolean().optional().default(false),
  })
  .refine(
    (data) => data.orderType !== "preorder" || (data.scheduledDate && data.scheduledTimeSlot),
    { message: "تاریخ و ساعت پیش‌سفارش الزامی است" },
  )
  .refine(
    (data) =>
      data.orderType !== "instant" ||
      data.deliveryMethod !== "pickup" ||
      (data.scheduledDate && data.scheduledTimeSlot),
    { message: "ساعت تحویل حضوری الزامی است" },
  )
  .refine((data) => data.deliveryMethod !== "delivery" || !!data.addressId, {
    message: "لطفاً یک آدرس برای ارسال انتخاب کنید",
  });

ordersRouter.post(
  "/",
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: "اطلاعات سفارش نامعتبر است" });
      return;
    }
    const { addressId, deliveryMethod, customerName, note, orderType, scheduledTimeSlot, discountCode, useWallet } =
      parsed.data;
    const { sub: customerId, phone: customerPhone } = req.customer!;

    let appliedDiscount: { id: string; code: string; percent: number; isPersonal: boolean } | null = null;
    if (discountCode) {
      const discount = await prisma.discountCode.findUnique({
        where: { code: discountCode.toUpperCase() },
      });
      if (!discount || !discount.isActive) {
        res.status(400).json({ error: "کد تخفیف معتبر نیست" });
        return;
      }
      if (discount.customerId && discount.customerId !== customerId) {
        res.status(400).json({ error: "این کد تخفیف مخصوص شما نیست" });
        return;
      }
      if (discount.usedAt) {
        res.status(400).json({ error: "این کد تخفیف قبلاً استفاده شده است" });
        return;
      }
      if (discount.expiresAt && discount.expiresAt.getTime() < Date.now()) {
        res.status(400).json({ error: "این کد تخفیف منقضی شده است" });
        return;
      }
      appliedDiscount = {
        id: discount.id,
        code: discount.code,
        percent: discount.percent,
        isPersonal: !!discount.customerId,
      };
    }

    const settings = await getSettings();
    if (!isSiteOpen(settings) && orderType !== "preorder") {
      res
        .status(400)
        .json({ error: "امروز فلوریش تعطیل است و فقط ثبت پیش‌سفارش امکان‌پذیر است" });
      return;
    }

    let scheduledDate: Date | undefined;
    if (orderType === "preorder") {
      scheduledDate = new Date(parsed.data.scheduledDate!);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const minDate = new Date(today);
      minDate.setDate(minDate.getDate() + MIN_PREORDER_DAYS_AHEAD);
      const maxDate = new Date(today);
      maxDate.setDate(maxDate.getDate() + MIN_PREORDER_DAYS_AHEAD + MAX_PREORDER_DAYS_AHEAD - 1);
      if (Number.isNaN(scheduledDate.getTime()) || scheduledDate < minDate || scheduledDate > maxDate) {
        res.status(400).json({ error: "تاریخ پیش‌سفارش نامعتبر است" });
        return;
      }
    } else if (deliveryMethod === "pickup") {
      // Instant pickup: the customer picks today or tomorrow plus a time slot. A day of slack on
      // each side tolerates the server and customer sitting in different timezones.
      scheduledDate = new Date(parsed.data.scheduledDate!);
      const today = new Date();
      today.setUTCHours(0, 0, 0, 0);
      const minDate = new Date(today);
      minDate.setUTCDate(minDate.getUTCDate() - 1);
      const maxDate = new Date(today);
      maxDate.setUTCDate(maxDate.getUTCDate() + 2);
      if (
        Number.isNaN(scheduledDate.getTime()) ||
        scheduledDate < minDate ||
        scheduledDate > maxDate ||
        !/^\d{2}:\d{2} - \d{2}:\d{2}$/.test(scheduledTimeSlot ?? "")
      ) {
        res.status(400).json({ error: "زمان تحویل حضوری نامعتبر است" });
        return;
      }
    }

    const address =
      deliveryMethod === "delivery"
        ? await prisma.address.findFirst({ where: { id: addressId, customerId } })
        : null;
    if (deliveryMethod === "delivery") {
      if (!address) {
        res.status(404).json({ error: "آدرس یافت نشد" });
        return;
      }
      if (address.lat == null || address.lng == null) {
        res.status(400).json({ error: "موقعیت مکانی این آدرس ثبت نشده است" });
        return;
      }
    }

    const cartItems = await prisma.cartItem.findMany({
      where: { customerId },
      include: {
        product: { include: { addons: { select: { addonId: true } }, ...stockGroupInclude } },
        variant: true,
      },
    });
    if (cartItems.length === 0) {
      res.status(400).json({ error: "سبد خرید خالی است" });
      return;
    }
    // Hidden products are off the storefront for every order type, preorders included.
    const hiddenItem = cartItems.find((item) => !item.product.isVisible);
    if (hiddenItem) {
      res.status(400).json({ error: `«${hiddenItem.product.title}» دیگر قابل سفارش نیست` });
      return;
    }
    if (orderType === "preorder") {
      // Preorder availability depends only on allowPreorder — general isAvailable/stock don't apply.
      const notPreorderable = cartItems.find((item) => !item.product.allowPreorder);
      if (notPreorderable) {
        res
          .status(400)
          .json({ error: `«${notPreorderable.product.title}» قابل پیش‌سفارش نیست` });
        return;
      }
      const wrongDayItems = cartItems.filter(
        (item) => !isPreorderableOnDate(item.product.preorderWeekdays, scheduledDate!),
      );
      if (wrongDayItems.length > 0) {
        const names = wrongDayItems.map((item) => `«${item.product.title}»`).join("، ");
        const verb = wrongDayItems.length > 1 ? "نیستند" : "نیست";
        res.status(400).json({
          error: `${names} برای روز ${weekdayNameFa(scheduledDate!)} قابل پیش‌سفارش ${verb}`,
        });
        return;
      }
    } else {
      const unavailableItem = cartItems.find((item) => !item.product.isAvailable);
      if (unavailableItem) {
        res.status(400).json({ error: `«${unavailableItem.product.title}» دیگر موجود نیست` });
        return;
      }
      // Products that draw on one shared stock pool (a parent and its dependents) can't together exceed it.
      const groups = new Map<string, { pool: number; quantity: number; titles: string[] }>();
      for (const item of cartItems) {
        const groupId = stockGroupId(item.product);
        if (!groupId) continue;
        const pool = item.product.stock;
        if (pool == null) continue;
        const group = groups.get(groupId) ?? { pool, quantity: 0, titles: [] };
        group.quantity += item.quantity;
        if (!group.titles.includes(item.product.title)) group.titles.push(item.product.title);
        groups.set(groupId, group);
      }
      const overdrawn = [...groups.values()].find((g) => g.quantity > g.pool);
      if (overdrawn) {
        const names = overdrawn.titles.map((t) => `«${t}»`).join("، ");
        res.status(400).json({
          error: `موجودی کافی نیست؛ از مجموع ${names} حداکثر ${overdrawn.pool} عدد قابل سفارش است`,
        });
        return;
      }
    }
    if (deliveryMethod === "delivery") {
      const pickupOnlyItems = cartItems.filter((item) => item.product.pickupOnly);
      if (pickupOnlyItems.length > 0) {
        const names = pickupOnlyItems.map((item) => `«${item.product.title}»`).join("، ");
        const verb = pickupOnlyItems.length > 1 ? "هستند" : "است";
        res.status(400).json({ error: `${names} فقط با تحویل حضوری قابل سفارش ${verb}` });
        return;
      }
    }

    const cartAddons = await resolveItemAddons(cartItems);
    // One order row per cart line. Its ticked addons are snapshotted by name/price and their cost is
    // added on top of the discounted unit price (the product discount doesn't apply to addons).
    const orderItems = cartItems.map((item, index) => {
      const basePrice = item.variant ? item.variant.price : item.product.price;
      const addons = cartAddons[index];
      return {
        productId: item.productId,
        variantId: item.variantId,
        title: item.product.title,
        variantTitle: item.variant?.title,
        addons: addons.length > 0 ? addons.map(({ name, price }) => ({ name, price })) : undefined,
        price:
          getDiscountedPrice(basePrice, getEffectiveDiscountPercent(item.product, orderType)) +
          sumAddonPrices(addons),
        quantity: item.quantity,
      };
    });

    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const discountAmount = appliedDiscount
      ? Math.round((subtotal * appliedDiscount.percent) / 100)
      : 0;
    const tax = Math.round((subtotal - discountAmount) * TAX_RATE);
    const shippingResult =
      deliveryMethod === "delivery" && address
        ? await calculateShipping(address.lat!, address.lng!)
        : { distanceKm: undefined, shippingCost: 0, outOfRange: false };
    if (deliveryMethod === "delivery" && shippingResult.outOfRange) {
      res
        .status(400)
        .json({ error: "این آدرس خارج از محدوده سرویس‌دهی فلوریش است" });
      return;
    }
    const { distanceKm, shippingCost } = shippingResult;
    const total = subtotal - discountAmount + tax + shippingCost;

    let walletAmountUsed = 0;
    if (useWallet) {
      const customer = await prisma.customer.findUnique({ where: { id: customerId } });
      if (customer && customer.walletBalance > 0) {
        walletAmountUsed = Math.min(customer.walletBalance, total);
      }
    }

    const order = await prisma.order.create({
      data: {
        customerId,
        customerPhone,
        loyaltyTomanPerPoint: settings.loyaltyTomanPerPoint,
        customerName,
        note,
        orderType,
        deliveryMethod,
        scheduledDate,
        scheduledTimeSlot: scheduledDate ? scheduledTimeSlot : undefined,
        addressId: address?.id,
        addressText:
          deliveryMethod === "delivery" && address
            ? [address.address, address.details].filter(Boolean).join(" — ")
            : "مراجعه حضوری به فلوریش",
        distanceKm,
        subtotal,
        discountCode: appliedDiscount?.code,
        discountAmount,
        tax,
        shippingCost,
        total,
        walletAmountUsed,
        items: { create: orderItems },
      },
      include: { items: true },
    });

    if (walletAmountUsed > 0) {
      await redeemWallet(customerId, walletAmountUsed, order.id);
    }

    const payableAmount = total - walletAmountUsed;

    if (payableAmount <= 0) {
      const paidOrder = await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: "paid" },
        include: { items: true },
      });
      await prisma.cartItem.deleteMany({ where: { customerId } });
      if (appliedDiscount?.isPersonal) {
        await prisma.discountCode.update({
          where: { id: appliedDiscount.id },
          data: { usedAt: new Date(), isActive: false },
        });
      }
      if (orderType !== "preorder") {
        await decrementStockForItems(paidOrder.items);
      }
      await notifyAdminOfNewOrder(paidOrder);
      await notifyLoyaltyUpgrade(customerId);
      res.status(201).json({ order: paidOrder, paymentUrl: null });
      return;
    }

    try {
      const { authority, payUrl } = await requestZarinpalPayment({
        amountToman: payableAmount,
        description: `پرداخت سفارش فلوریش #${order.id}`,
        callbackUrl: `${env.apiUrl}/api/orders/${order.id}/payment/callback`,
        mobile: customerPhone,
      });
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentAuthority: authority },
      });
      res.status(201).json({ order, paymentUrl: payUrl });
    } catch (err) {
      console.error("Zarinpal payment request failed:", err);
      await refundWalletHold(order.id);
      const message = err instanceof Error ? err.message : "خطا در اتصال به درگاه پرداخت";
      res.status(502).json({ error: message, orderId: order.id });
    }
  }),
);

ordersRouter.get(
  "/:id/payment/callback",
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });
    const authority = typeof req.query.Authority === "string" ? req.query.Authority : undefined;
    const status = typeof req.query.Status === "string" ? req.query.Status : undefined;

    if (!order || !order.paymentAuthority || order.paymentAuthority !== authority) {
      res.redirect(`${env.appUrl}/checkout/result?status=failed`);
      return;
    }

    if (status !== "OK") {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: "failed" },
      });
      await refundWalletHold(order.id);
      res.redirect(`${env.appUrl}/checkout/result?status=failed&orderId=${order.id}`);
      return;
    }

    const verified = await verifyZarinpalPayment({
      amountToman: order.total - order.walletAmountUsed,
      authority: order.paymentAuthority,
    });

    if (!verified.ok) {
      await prisma.order.update({
        where: { id: order.id },
        data: { paymentStatus: "failed" },
      });
      await refundWalletHold(order.id);
      res.redirect(`${env.appUrl}/checkout/result?status=failed&orderId=${order.id}`);
      return;
    }

    await prisma.order.update({
      where: { id: order.id },
      data: { paymentStatus: "paid", paymentRefId: verified.refId },
    });
    if (order.customerId) {
      await prisma.cartItem.deleteMany({ where: { customerId: order.customerId } });
    }
    if (order.discountCode) {
      // Only personal (customer-scoped) codes are single-use — consume it now that payment is confirmed.
      await prisma.discountCode.updateMany({
        where: { code: order.discountCode, customerId: { not: null }, usedAt: null },
        data: { usedAt: new Date(), isActive: false },
      });
    }
    if (order.orderType !== "preorder") {
      await decrementStockForItems(order.items);
    }
    await notifyAdminOfNewOrder(order);
    await notifyLoyaltyUpgrade(order.customerId);
    res.redirect(`${env.appUrl}/checkout/result?status=paid&orderId=${order.id}`);
  }),
);
