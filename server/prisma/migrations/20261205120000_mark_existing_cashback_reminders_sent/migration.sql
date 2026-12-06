-- Customers whose cashback is about to expire were already texted by the previous system.
-- Mark every grant currently inside the 4-day reminder window as reminded, so the new
-- daily reminder only ever texts grants that enter the window after this deploy.
UPDATE "WalletTransaction"
SET "expiryReminderSentAt" = NOW()
WHERE "type" = 'cashback'
  AND "remainingAmount" > 0
  AND "reversedAt" IS NULL
  AND "expiryReminderSentAt" IS NULL
  AND "expiresAt" > NOW()
  AND "expiresAt" <= NOW() + INTERVAL '4 days';
