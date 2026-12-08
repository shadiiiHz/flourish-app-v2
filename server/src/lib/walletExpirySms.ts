import { env } from "./env.js";
import { formatJalaliDate, toPersianDigits } from "./customerDiscountSms.js";
import { prisma } from "./prisma.js";
import { sendPatternSms } from "./sms.js";
import { notifyTelegramAdminMessage } from "./telegram.js";
import { getTehranHour, nextTehranHour } from "./tehranDate.js";

/** How many days before a cashback grant expires its owner gets the reminder SMS. */
const REMINDER_DAYS_BEFORE_EXPIRY = 4;

/** Tehran wall-clock hour (0-23) the daily reminder run happens at. */
const REMINDER_HOUR_TEHRAN = 9;

/**
 * A server that was down at REMINDER_HOUR_TEHRAN catches up when it boots, but
 * only before this hour — later than that the texts simply wait for tomorrow.
 */
const REMINDER_LATEST_HOUR_TEHRAN = 20;

/** Only customers with at least this much (Toman) about to expire are worth an SMS. */
const MIN_REMINDER_AMOUNT = 30_000;

/** Thrown inside the claim transaction to roll it back when the customer is under the minimum. */
class BelowThreshold extends Error {}

/** True while a run is in progress, so a second trigger (boot catch-up + timer) is dropped. */
let running = false;

/**
 * Texts every customer whose unspent cashback expiring within the next
 * REMINDER_DAYS_BEFORE_EXPIRY days totals at least MIN_REMINDER_AMOUNT — one
 * SMS per customer, covering all their grants in that window. Meant to run
 * once a day (see startCashbackExpiryReminderCron). Each grant is
 * claimed (expiryReminderSentAt) atomically before sending, so overlapping
 * runs or a restart never text the same grant twice. Best-effort like the
 * other MeliPayamak notifications: it never throws.
 * Approved template: {0} = unspent cashback in Toman, {1} = Jalali date it is
 * valid until (the soonest expiry among the grants).
 */
export async function sendCashbackExpiryReminders(): Promise<void> {
  if (!env.melipayamakCashbackExpiryBodyId || running) return;
  running = true;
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
        // Claim the grants in one transaction, and only the ones nobody else has claimed, so
        // overlapping runs can never both text the same grant — nor text a total that includes
        // grants the other run already covered. Below the minimum, the claim is rolled back.
        let claimed: { id: string; remainingAmount: number | null; expiresAt: Date | null }[];
        try {
          claimed = await prisma.$transaction(async (tx) => {
            const mine: string[] = [];
            for (const lot of group) {
              const res = await tx.walletTransaction.updateMany({
                where: { id: lot.id, expiryReminderSentAt: null, remainingAmount: { gt: 0 }, reversedAt: null },
                data: { expiryReminderSentAt: new Date() },
              });
              if (res.count === 1) mine.push(lot.id);
            }
            const fresh = await tx.walletTransaction.findMany({
              where: { id: { in: mine } },
              select: { id: true, remainingAmount: true, expiresAt: true },
            });
            const sum = fresh.reduce((acc, l) => acc + (l.remainingAmount ?? 0), 0);
            if (fresh.length === 0 || sum < MIN_REMINDER_AMOUNT) throw new BelowThreshold();
            return fresh;
          });
        } catch (err) {
          if (err instanceof BelowThreshold) continue;
          throw err;
        }
        const total = claimed.reduce((sum, l) => sum + (l.remainingAmount ?? 0), 0);
        const customer = await prisma.customer.findUnique({
          where: { id: customerId },
          select: { phone: true, firstName: true, lastName: true },
        });
        if (!customer) continue;
        const earliest = new Date(Math.min(...claimed.map((l) => l.expiresAt!.getTime())));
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
        await notifyTelegramAdminMessage(
          "یادآوری انقضای کش‌بک 💰",
          `پیامک یادآوری انقضای کش‌بک برای ${name} ارسال شد: ${amountText} تومان تا تاریخ ${dateText} اعتبار دارد.`,
        );
      } catch (err) {
        console.error("Failed to send cashback expiry reminder SMS:", err);
      }
    }
  } catch (err) {
    console.error("Failed to run cashback expiry reminders:", err);
  } finally {
    running = false;
  }
}

/**
 * Runs sendCashbackExpiryReminders every day at REMINDER_HOUR_TEHRAN (Tehran
 * time), so customers are never texted in the middle of the night. A chained
 * timeout, not a fixed interval, so it stays on that hour across restarts
 * instead of drifting to whenever the server booted. Call once from the
 * server entrypoint. If the process was down at that hour (a deploy, a crash),
 * it catches up on boot as long as it is between REMINDER_HOUR_TEHRAN and
 * REMINDER_LATEST_HOUR_TEHRAN; a boot at 3am sends nothing early. Re-running
 * is safe: grants already texted are skipped.
 */
export function startCashbackExpiryReminderCron(): void {
  const hourNow = getTehranHour(new Date());
  if (hourNow >= REMINDER_HOUR_TEHRAN && hourNow < REMINDER_LATEST_HOUR_TEHRAN) {
    sendCashbackExpiryReminders();
  }

  const schedule = () => {
    const delay = nextTehranHour(REMINDER_HOUR_TEHRAN, new Date()).getTime() - Date.now();
    setTimeout(() => {
      sendCashbackExpiryReminders().finally(schedule);
    }, Math.max(delay, 1000));
  };
  schedule();
}
