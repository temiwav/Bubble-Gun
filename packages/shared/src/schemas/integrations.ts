import { z } from 'zod';

// ── Integration configuration payloads (admin) ─────────────────
// Secrets are write-only: they are stored encrypted and never returned.

export const supabaseConfigSchema = z.object({
  projectUrl: z
    .string()
    .trim()
    .url()
    .regex(/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i, 'Expected https://<ref>.supabase.co')
    .or(z.literal('')),
  anonKey: z.string().trim().max(2048).or(z.literal('')).optional(),
});
export type SupabaseConfigInput = z.infer<typeof supabaseConfigSchema>;

export const resendConfigSchema = z.object({
  senderName: z.string().trim().min(1).max(120).or(z.literal('')),
  senderEmail: z.string().trim().email().or(z.literal('')),
  supportEmail: z.string().trim().email().or(z.literal('')),
  websiteUrl: z.string().trim().url().or(z.literal('')),
});
export type ResendConfigInput = z.infer<typeof resendConfigSchema>;

export const bachsConfigSchema = z.object({
  environment: z.enum(['sandbox', 'live']),
  checkoutEnabled: z.boolean(),
});
export type BachsConfigInput = z.infer<typeof bachsConfigSchema>;

export const googleConfigSchema = z.object({
  clientId: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+\.apps\.googleusercontent\.com$/i, 'Invalid Google client ID')
    .or(z.literal('')),
});
export type GoogleConfigInput = z.infer<typeof googleConfigSchema>;

/** Write-only secret slots per provider. Empty string clears a slot. */
export const integrationSecretsSchema = z.object({
  secrets: z.record(
    z
      .string()
      .trim()
      .min(1)
      .max(80)
      .regex(/^[a-zA-Z][a-zA-Z0-9._-]*$/, 'Invalid secret slot name'),
    z.string().max(4096),
  ),
});
export type IntegrationSecretsInput = z.infer<typeof integrationSecretsSchema>;

export const resendTestSchema = z.object({
  /** When set, actually sends a test email to this address. */
  testRecipient: z.string().trim().email().optional(),
});
export type ResendTestInput = z.infer<typeof resendTestSchema>;

// ── Public store settings (storefront-safe subset) ─────────────

export const storeContactSchema = z.object({
  storeDescription: z.string().trim().max(500).nullable(),
  websiteUrl: z.string().trim().url().nullable().or(z.literal('')),
  businessEmail: z.string().trim().email().nullable().or(z.literal('')),
  supportEmail: z.string().trim().email().nullable().or(z.literal('')),
  supportPhone: z.string().trim().max(30).nullable().or(z.literal('')),
  whatsappNumber: z.string().trim().max(30).nullable().or(z.literal('')),
  supportHours: z.string().trim().max(120).nullable().or(z.literal('')),
  businessAddress: z.string().trim().max(300).nullable(),
  instagramUrl: z.string().trim().url().nullable().or(z.literal('')),
  facebookUrl: z.string().trim().url().nullable().or(z.literal('')),
  tiktokUrl: z.string().trim().url().nullable().or(z.literal('')),
  xUrl: z.string().trim().url().nullable().or(z.literal('')),
  youtubeUrl: z.string().trim().url().nullable().or(z.literal('')),
});
export type StoreContactInput = z.infer<typeof storeContactSchema>;

export const storeGeneralSchema = z.object({
  storeName: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(200).nullable(),
  storeDescription: z.string().trim().max(500).nullable(),
  logoUrl: z.string().trim().max(500).nullable().or(z.literal('')),
  websiteUrl: z.string().trim().url().nullable().or(z.literal('')),
  currency: z.string().trim().length(3).regex(/^[A-Z]{3}$/),
  currencySymbol: z.string().trim().min(1).max(4).nullable().or(z.literal('')),
  timezone: z.string().trim().min(1).max(60),
  maintenanceMode: z.boolean(),
});
export type StoreGeneralInput = z.infer<typeof storeGeneralSchema>;

export const wholesaleSettingsSchema = z.object({
  defaultMinOrderQuantity: z.number().int().min(1).max(100_000),
  payOnDeliveryEnabled: z.boolean(),
  fullOnlinePaymentEnabled: z.boolean(),
  podCommitmentFeePercent: z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .nullable(),
  minCommitmentFee: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/)
    .nullable(),
  defaultLowStockThreshold: z.number().int().min(0).max(1_000_000),
});
export type WholesaleSettingsInput = z.infer<typeof wholesaleSettingsSchema>;
