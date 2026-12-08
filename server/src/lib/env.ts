import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: required("DATABASE_URL"),
  jwtSecret: required("JWT_SECRET"),
  corsOrigin: process.env.CORS_ORIGIN ?? "http://localhost:5173",
  adminSeedEmail: process.env.ADMIN_SEED_EMAIL,
  adminSeedPassword: process.env.ADMIN_SEED_PASSWORD,
  adminSeedName: process.env.ADMIN_SEED_NAME ?? "مدیر فلوریش",
  melipayamakApiKey: process.env.MELIPAYAMAK_API_KEY,
  melipayamakSender: process.env.MELIPAYAMAK_SENDER,
  melipayamakUsername: process.env.MELIPAYAMAK_USERNAME,
  melipayamakOtpBodyId: process.env.MELIPAYAMAK_OTP_BODY_ID
    ? Number(process.env.MELIPAYAMAK_OTP_BODY_ID)
    : undefined,
  melipayamakAdminOrderBodyId: process.env.MELIPAYAMAK_ADMIN_ORDER_BODY_ID
    ? Number(process.env.MELIPAYAMAK_ADMIN_ORDER_BODY_ID)
    : undefined,
  melipayamakBirthdayBodyId: process.env.MELIPAYAMAK_BIRTHDAY_BODY_ID
    ? Number(process.env.MELIPAYAMAK_BIRTHDAY_BODY_ID)
    : undefined,
  melipayamakWelcomeBodyId: process.env.MELIPAYAMAK_WELCOME_BODY_ID
    ? Number(process.env.MELIPAYAMAK_WELCOME_BODY_ID)
    : undefined,
  melipayamakCustomerDiscountBodyId: process.env.MELIPAYAMAK_CUSTOMER_DISCOUNT_BODY_ID
    ? Number(process.env.MELIPAYAMAK_CUSTOMER_DISCOUNT_BODY_ID)
    : undefined,
  melipayamakLoyaltyUpgradeBodyId: process.env.MELIPAYAMAK_LOYALTY_UPGRADE_BODY_ID
    ? Number(process.env.MELIPAYAMAK_LOYALTY_UPGRADE_BODY_ID)
    : undefined,
  melipayamakCashbackExpiryBodyId: process.env.MELIPAYAMAK_CASHBACK_EXPIRY_BODY_ID
    ? Number(process.env.MELIPAYAMAK_CASHBACK_EXPIRY_BODY_ID)
    : undefined,
  telegramBotToken: process.env.TELEGRAM_BOT_TOKEN,
  telegramChatId: process.env.TELEGRAM_CHAT_ID,
  adminNotifyPhone: process.env.ADMIN_NOTIFY_PHONE,
  zarinpalMerchantId: process.env.ZARINPAL_MERCHANT_ID,
  zarinpalSandbox: process.env.ZARINPAL_SANDBOX === "true",
  revalidateSecret: process.env.REVALIDATE_SECRET,
  apiUrl: process.env.API_URL ?? `http://localhost:${Number(process.env.PORT ?? 4000)}`,
  appUrl: process.env.APP_URL ?? process.env.CORS_ORIGIN ?? "http://localhost:5173",
  storeLat: Number(process.env.STORE_LAT ?? 36.6549149),
  storeLng: Number(process.env.STORE_LNG ?? 51.4902702),
};
