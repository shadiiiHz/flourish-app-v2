import { env } from "./env.js";
import { formatJalaliDate, toPersianDigits } from "./customerDiscountSms.js";
import { prisma } from "./prisma.js";
import { sendPatternSms } from "./sms.js";

/** How many days before a cashback grant expires its owner gets the reminder SMS. */
const REMINDER_DAYS_BEFORE_EXPIRY = 4;

/** Only customers with at least this much (Toman) about to expire are worth an SMS. */
const MIN_REMINDER_AMOUNT = 30_000;

/**
 * Texts every customer whose unspent cashback expiring within the next
 * REMINDER_DAYS_BEFORE_EXPIRY days totals at least MIN_REMINDER_AMOUNT — one
 * SMS per customer, covering all their grants in that window. Meant to run from the daily sweep. Each grant is
 * claimed (expiryReminderSentAt) atomically before sending, so overlapping
 * runs or a restart never text the same grant twice. Best-effort like the
 * other MeliPayamak notifications: it never throws.
 * Approved template: {0} = unspent cashback in Toman, {1} = Jalali date it is
 * valid until (the soonest expiry among the grants).
 */
export async function sendCashbackExpiryReminders(): Promise<void> {
  if (!env.melipayamakCashbackExpiryBodyId) return;
  try {
    const now = new Date();
    const lots = await prisma.walletTransaction.findMany({
      where: {
        type: "cashback",
        remainingAmount: { gt: 0 },
        reversedAt: null,
        expiryReminderSentAt: null,
        expiresAt: { gt: now, lte: new Date(now.getTime() + REMINDER_DAYS_BEFORE_EXPIRY * 86400000) },
      },
      select: { id: true, customerId: true, remainingAmount: true, expiresAt: true },
    });
    const byCustomer = new Map<string, typeof lots>();
    for (const lot of lots) {
      byCustomer.set(lot.customerId, [...(byCustomer.get(lot.customerId) ?? []), lot]);
    }

    for (const [customerId, group] of byCustomer) {
      try {
        const total = group.reduce((sum, l) => sum + (l.remainingAmount ?? 0), 0);
        if (total < MIN_REMINDER_AMOUNT) continue;
        const claimed = await prisma.walletTransaction.updateMany({
          where: { id: { in: group.map((l) => l.id) }, expiryReminderSentAt: null, remainingAmount: { gt: 0 } },
          data: { expiryReminderSentAt: new Date() },
        });
        if (claimed.count === 0) continue;
        const customer = await prisma.customer.findUnique({
          where: { id: customerId },
          select: { phone: true, firstName: true, lastName: true },
        });
        if (!customer) continue;
        const earliest = new Date(Math.min(...group.map((l) => l.expiresAt!.getTime())));
        const amountText = toPersianDigits(total.toLocaleString("en-US"));
        const dateText = formatJalaliDate(earliest);
        await sendPatternSms(customer.phone, env.melipayamakCashbackExpiryBodyId, [amountText, dateText]);

        // Only once the SMS actually went out; an inbox failure must not look like an SMS failure.
        const name = [customer.firstName, customer.lastName].filter(Boolean).join(" ") || customer.phone;
        await prisma.adminMessage
          .create({
            data: {
              type: "cashback_expiry",
              customerId,
              title: "یادآوری انقضای کش‌بک 💰",
              body: `پیامک یادآوری انقضای کش‌بک برای ${name} ارسال شد: ${amountText} تومان تا تاریخ ${dateText} اعتبار دارد.`,
            },
          })
          .catch((err) => console.error("Failed to create cashback expiry admin message:", err));
      } catch (err) {
        console.error("Failed to send cashback expiry reminder SMS:", err);
      }
    }
  } catch (err) {
    console.error("Failed to run cashback expiry reminders:", err);
  }
}
