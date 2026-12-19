-- Notification idempotency: a unique dedupe key per logical event so repeated
-- webhooks/callbacks cannot trigger duplicate customer emails.

ALTER TABLE "notifications" ADD COLUMN "dedupe_key" TEXT;
CREATE UNIQUE INDEX "notifications_dedupe_key_key" ON "notifications"("dedupe_key");
