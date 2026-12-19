-- Iteration 6: integrations, encrypted secrets store, email delivery log,
-- OAuth-linked users and expanded store settings.

-- users: nullable password (OAuth-only accounts), Google link, terms acceptance
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;
ALTER TABLE "users" ADD COLUMN "google_id" TEXT;
ALTER TABLE "users" ADD COLUMN "terms_accepted_at" TIMESTAMP(3);
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");

-- store_settings: storefront identity, contact/social, locale, maintenance
ALTER TABLE "store_settings" ADD COLUMN "store_description" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "website_url" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "business_email" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "whatsapp_number" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "support_hours" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "instagram_url" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "facebook_url" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "tiktok_url" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "x_url" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "youtube_url" TEXT;
-- No DB default for currency_symbol: the naira sign literal cannot be encoded
-- on non-UTF8 dev databases; the application layer falls back to it when null.
ALTER TABLE "store_settings" ADD COLUMN "currency_symbol" TEXT;
ALTER TABLE "store_settings" ADD COLUMN "timezone" TEXT NOT NULL DEFAULT 'Africa/Lagos';
ALTER TABLE "store_settings" ADD COLUMN "maintenance_mode" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "store_settings" ADD COLUMN "min_commitment_fee" DECIMAL(12,2);

-- Non-secret per-provider configuration + status.
CREATE TABLE "integration_configs" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "environment" TEXT NOT NULL DEFAULT 'sandbox',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "config" JSONB NOT NULL DEFAULT '{}',
    "last_tested_at" TIMESTAMP(3),
    "last_test_ok" BOOLEAN,
    "last_test_message" TEXT,
    "last_webhook_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "integration_configs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "integration_configs_provider_key" ON "integration_configs"("provider");

-- AES-256-GCM-encrypted secret material; plaintext is never stored or returned.
CREATE TABLE "integration_secrets" (
    "id" TEXT NOT NULL,
    "config_id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "ciphertext" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "auth_tag" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "integration_secrets_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "integration_secrets_config_id_fkey" FOREIGN KEY ("config_id")
        REFERENCES "integration_configs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "integration_secrets_config_id_key_key" ON "integration_secrets"("config_id", "key");

-- Provider-level email delivery log.
CREATE TABLE "email_deliveries" (
    "id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "template" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'resend',
    "provider_id" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "email_deliveries_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "email_deliveries_status_created_at_idx" ON "email_deliveries"("status", "created_at");
CREATE INDEX "email_deliveries_recipient_idx" ON "email_deliveries"("recipient");
