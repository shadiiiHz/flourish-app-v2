import { env } from "./env.js";
import { prisma } from "./prisma.js";
import { formatOrderNumber } from "./orderNumber.js";

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/**
 * Posts an HTML-formatted message to the Flourish Telegram group via the Bot API.
 * Best-effort: no-op when TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID aren't set, and
 * failures are only logged so they never break the request that triggered them.
 */
export async function sendTelegram(html: string): Promise<void> {
  if (!env.telegramBotToken || !env.telegramChatId) return;
  try {
    const res = await fetch(`https://api.telegram.org/bot${env.telegramBotToken}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: env.telegramChatId,
        text: html,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) console.error(`Telegram sendMessage failed: HTTP ${res.status} — ${await res.text()}`);
  } catch (err) {
    console.error("Failed to send Telegram message:", err);
  }
}

/** Mirrors an admin-panel inbox message to the Telegram group. */
export function notifyTelegramAdminMessage(title: string, body: string): Promise<void> {
  return sendTelegram(`🔔 <b>${escapeHtml(title)}</b>\n${escapeHtml(body)}`);
}

/** Announces a new (paid or manually entered) order to the Telegram group. */
export async function notifyTelegramNewOrder(orderId: string): Promise<void> {
  if (!env.telegramBotToken || !env.telegramChatId) return;
  try {
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) return;
    const items = order.items
      .map((i) => `• ${escapeHtml(i.title)}${i.variantTitle ? ` (${escapeHtml(i.variantTitle)})` : ""} × ${i.quantity}`)
      .join("\n");
    const lines = [
      `🛍 <b>سفارش جدید ${formatOrderNumber(order.orderNumber)}</b>`,
      `👤 ${escapeHtml(order.customerName || "—")} — ${escapeHtml(order.customerPhone)}`,
      `🚚 ${order.deliveryMethod === "delivery" ? "ارسال" : "حضوری"}${order.orderType === "preorder" ? " · پیش‌سفارش" : ""}`,
      order.addressText ? `📍 ${escapeHtml(order.addressText)}` : "",
      items,
      order.note ? `📝 ${escapeHtml(order.note)}` : "",
      `💰 مبلغ کل: ${order.total.toLocaleString("en-US")} تومان`,
    ];
    await sendTelegram(lines.filter(Boolean).join("\n"));
  } catch (err) {
    console.error("Failed to notify Telegram of new order:", err);
  }
}
