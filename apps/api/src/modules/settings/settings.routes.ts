import { Router } from 'express';
import type { PrismaClient, StoreSettings } from '@prisma/client';
import {
  storeContactSchema,
  storeGeneralSchema,
  wholesaleSettingsSchema,
} from '@bubblerush/shared';
import { auditLog } from '../../lib/audit.js';
import { requireAuth, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';

async function getSettings(db: PrismaClient): Promise<StoreSettings> {
  return db.storeSettings.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
}

const emptyToNull = (v: string | null | undefined) => (v ? v : null);

/** Storefront-safe settings — no secrets, no admin internals. */
function toPublic(s: StoreSettings) {
  return {
    storeName: s.storeName,
    tagline: s.tagline,
    storeDescription: s.storeDescription,
    logoUrl: s.logoUrl,
    websiteUrl: s.websiteUrl,
    currency: s.currency,
    currencySymbol: s.currencySymbol ?? '₦',
    timezone: s.timezone,
    maintenanceMode: s.maintenanceMode,
    businessEmail: s.businessEmail,
    supportEmail: s.supportEmail,
    supportPhone: s.supportPhone,
    whatsappNumber: s.whatsappNumber,
    supportHours: s.supportHours,
    businessAddress: s.businessAddress,
    instagramUrl: s.instagramUrl,
    facebookUrl: s.facebookUrl,
    tiktokUrl: s.tiktokUrl,
    xUrl: s.xUrl,
    youtubeUrl: s.youtubeUrl,
    pickupInfo: s.pickupInfo,
    standardDeliveryEnabled: s.standardDeliveryEnabled,
    expressDeliveryEnabled: s.expressDeliveryEnabled,
    storePickupEnabled: s.storePickupEnabled,
    fullOnlinePaymentEnabled: s.fullOnlinePaymentEnabled,
    payOnDeliveryEnabled: s.payOnDeliveryEnabled,
    podCommitmentFeePercent: s.podCommitmentFeePercent?.toString() ?? null,
  };
}

/** Public storefront settings (no auth). */
export function createSettingsRouter(db: PrismaClient): Router {
  const router = Router();
  router.get('/public', async (_req, res) => {
    res.json({ data: toPublic(await getSettings(db)) });
  });
  return router;
}

/** Admin store-settings sections (ADMIN only — business settings permission). */
export function createAdminSettingsRouter(db: PrismaClient): Router {
  const router = Router();
  router.use(requireAuth(), requireRole('ADMIN'));

  router.get('/', async (_req, res) => {
    const s = await getSettings(db);
    res.json({
      data: {
        ...toPublic(s),
        defaultMinOrderQuantity: s.defaultMinOrderQuantity,
        defaultLowStockThreshold: s.defaultLowStockThreshold,
        minCommitmentFee: s.minCommitmentFee?.toString() ?? null,
        orderNumberPrefix: s.orderNumberPrefix,
        standardDeliveryFee: s.standardDeliveryFee.toString(),
        pickupFee: s.pickupFee.toString(),
        standardDeliveryEstimate: s.standardDeliveryEstimate,
        expressDeliveryEstimate: s.expressDeliveryEstimate,
        pickupEstimate: s.pickupEstimate,
        notifyOrderPlaced: s.notifyOrderPlaced,
        notifyPaymentConfirmed: s.notifyPaymentConfirmed,
        notifyOrderFulfilled: s.notifyOrderFulfilled,
      },
    });
  });

  router.put('/general', validate({ body: storeGeneralSchema }), async (req, res) => {
    const b = res.locals.validated!.body as {
      storeName: string;
      tagline: string | null;
      storeDescription: string | null;
      logoUrl: string | null;
      websiteUrl: string | null;
      currency: string;
      currencySymbol: string | null;
      timezone: string;
      maintenanceMode: boolean;
    };
    const s = await db.storeSettings.update({
      where: { id: 1 },
      data: {
        storeName: b.storeName,
        tagline: b.tagline ?? undefined,
        storeDescription: b.storeDescription,
        logoUrl: emptyToNull(b.logoUrl),
        websiteUrl: emptyToNull(b.websiteUrl),
        currency: b.currency,
        currencySymbol: emptyToNull(b.currencySymbol) ?? undefined,
        timezone: b.timezone,
        maintenanceMode: b.maintenanceMode,
      },
    });
    await auditLog(db, req, {
      action: 'settings.general_update',
      entityType: 'StoreSettings',
      entityId: '1',
    });
    res.json({ data: toPublic(s) });
  });

  router.put('/contact', validate({ body: storeContactSchema }), async (req, res) => {
    const b = res.locals.validated!.body as Record<string, string | null>;
    const s = await db.storeSettings.update({
      where: { id: 1 },
      data: {
        storeDescription: b.storeDescription ?? undefined,
        websiteUrl: emptyToNull(b.websiteUrl),
        businessEmail: emptyToNull(b.businessEmail),
        supportEmail: emptyToNull(b.supportEmail),
        supportPhone: emptyToNull(b.supportPhone),
        whatsappNumber: emptyToNull(b.whatsappNumber),
        supportHours: emptyToNull(b.supportHours),
        businessAddress: b.businessAddress,
        instagramUrl: emptyToNull(b.instagramUrl),
        facebookUrl: emptyToNull(b.facebookUrl),
        tiktokUrl: emptyToNull(b.tiktokUrl),
        xUrl: emptyToNull(b.xUrl),
        youtubeUrl: emptyToNull(b.youtubeUrl),
      },
    });
    await auditLog(db, req, {
      action: 'settings.contact_update',
      entityType: 'StoreSettings',
      entityId: '1',
    });
    res.json({ data: toPublic(s) });
  });

  router.put('/wholesale', validate({ body: wholesaleSettingsSchema }), async (req, res) => {
    const b = res.locals.validated!.body as {
      defaultMinOrderQuantity: number;
      payOnDeliveryEnabled: boolean;
      fullOnlinePaymentEnabled: boolean;
      podCommitmentFeePercent: string | null;
      minCommitmentFee: string | null;
      defaultLowStockThreshold: number;
    };
    const s = await db.storeSettings.update({
      where: { id: 1 },
      data: {
        defaultMinOrderQuantity: b.defaultMinOrderQuantity,
        payOnDeliveryEnabled: b.payOnDeliveryEnabled,
        fullOnlinePaymentEnabled: b.fullOnlinePaymentEnabled,
        podCommitmentFeePercent: b.podCommitmentFeePercent,
        minCommitmentFee: b.minCommitmentFee,
        defaultLowStockThreshold: b.defaultLowStockThreshold,
      },
    });
    await auditLog(db, req, {
      action: 'settings.wholesale_update',
      entityType: 'StoreSettings',
      entityId: '1',
    });
    res.json({
      data: {
        defaultMinOrderQuantity: s.defaultMinOrderQuantity,
        defaultLowStockThreshold: s.defaultLowStockThreshold,
        minCommitmentFee: s.minCommitmentFee?.toString() ?? null,
        podCommitmentFeePercent: s.podCommitmentFeePercent?.toString() ?? null,
        payOnDeliveryEnabled: s.payOnDeliveryEnabled,
        fullOnlinePaymentEnabled: s.fullOnlinePaymentEnabled,
      },
    });
  });

  return router;
}
