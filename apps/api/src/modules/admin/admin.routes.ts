import { Router, type Request } from 'express';
import multer from 'multer';
import {
  adminCategoryInputSchema,
  adminImageUpdateSchema,
  adminInventoryInputSchema,
  adminPriceTierInputSchema,
  adminProductInputSchema,
  adminVariantInputSchema,
  deliverySettingsSchema,
  paginationQuerySchema,
  type AdminCategoryInput,
  type AdminImageUpdate,
  type AdminInventoryInput,
  type AdminPriceTierInput,
  type AdminProductInput,
  type AdminVariantInput,
  type DeliverySettingsInput,
} from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';
import { auditLog } from '../../lib/audit.js';
import { randomKey } from '../../lib/tokens.js';
import { requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import type { StorageProvider } from '../../storage/storage.js';
import type { AdminService } from './admin.service.js';
import type { PrismaClient } from '@prisma/client';

import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  validateImageUpload,
} from '../../storage/image-validation.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_TYPES[file.mimetype]) {
      cb(new HttpError(400, 'BAD_REQUEST', 'Only JPEG, PNG and WebP images are allowed'));
      return;
    }
    cb(null, true);
  },
});

export function createAdminRouter(
  db: PrismaClient,
  admin: AdminService,
  storage: StorageProvider,
): Router {
  const router = Router();
  router.use(requireRole('STAFF'));

  const audit = (req: Request, entry: Parameters<typeof auditLog>[2]) => auditLog(db, req, entry);
  const body = <T>(res: { locals: Express.Locals }) => res.locals.validated!.body as T;

  // ── Categories ──────────────────────────────────────────────
  router.get('/categories', async (_req, res) => {
    const categories = await db.category.findMany({
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: { _count: { select: { products: true } } },
    });
    res.json({ data: categories });
  });

  router.post('/categories', validate({ body: adminCategoryInputSchema }), async (req, res) => {
    const category = await admin.createCategory(body<AdminCategoryInput>(res));
    await audit(req, {
      action: 'category.create',
      entityType: 'Category',
      entityId: category.id,
      metadata: { after: category },
    });
    res.status(201).json({ data: category });
  });

  router.patch(
    '/categories/:id',
    validate({ body: adminCategoryInputSchema.partial() }),
    async (req, res) => {
      const category = await admin.updateCategory(
        req.params.id!,
        body<Partial<AdminCategoryInput>>(res),
      );
      await audit(req, {
        action: 'category.update',
        entityType: 'Category',
        entityId: category.id,
        metadata: { after: category },
      });
      res.json({ data: category });
    },
  );

  // ── Products ────────────────────────────────────────────────
  router.get('/products', validate({ query: paginationQuerySchema }), async (req, res) => {
    const q = res.locals.validated!.query as { page: number; pageSize: number };
    const raw = req.query as Record<string, string | undefined>;
    res.json({
      data: await admin.listProductsAdmin({ ...q, search: raw.search, status: raw.status }),
    });
  });

  router.get('/products/:id', async (req, res) => {
    res.json({ data: await admin.getProductAdmin(req.params.id!) });
  });

  router.post('/products', validate({ body: adminProductInputSchema }), async (req, res) => {
    const product = await admin.createProduct(body<AdminProductInput>(res));
    await audit(req, {
      action: 'product.create',
      entityType: 'Product',
      entityId: product.id,
      metadata: { after: { name: product.name, slug: product.slug } },
    });
    res.status(201).json({ data: product });
  });

  router.patch(
    '/products/:id',
    validate({ body: adminProductInputSchema.partial() }),
    async (req, res) => {
      const before = await admin.getProductAdmin(req.params.id!);
      const product = await admin.updateProduct(
        req.params.id!,
        body<Partial<AdminProductInput>>(res),
      );
      await audit(req, {
        action: 'product.update',
        entityType: 'Product',
        entityId: product.id,
        metadata: {
          before: { status: before.status, basePrice: before.basePrice.toString() },
          after: { status: product.status, basePrice: product.basePrice.toString() },
        },
      });
      res.json({ data: product });
    },
  );

  router.delete('/products/:id', requireRole('ADMIN'), async (req, res) => {
    const product = await admin.archiveProduct(req.params.id!);
    await audit(req, { action: 'product.archive', entityType: 'Product', entityId: product.id });
    res.json({ data: product });
  });

  // ── Variants ────────────────────────────────────────────────
  router.post(
    '/products/:id/variants',
    validate({ body: adminVariantInputSchema }),
    async (req, res) => {
      const variant = await admin.createVariant(req.params.id!, body<AdminVariantInput>(res));
      await audit(req, {
        action: 'variant.create',
        entityType: 'ProductVariant',
        entityId: variant.id,
      });
      res.status(201).json({ data: variant });
    },
  );

  router.patch(
    '/variants/:id',
    validate({ body: adminVariantInputSchema.partial() }),
    async (req, res) => {
      const variant = await admin.updateVariant(
        req.params.id!,
        body<Partial<AdminVariantInput>>(res),
      );
      await audit(req, {
        action: 'variant.update',
        entityType: 'ProductVariant',
        entityId: variant.id,
      });
      res.json({ data: variant });
    },
  );

  // ── Wholesale price tiers ───────────────────────────────────
  router.post(
    '/products/:id/price-tiers',
    validate({ body: adminPriceTierInputSchema }),
    async (req, res) => {
      const tier = await admin.upsertPriceTier(req.params.id!, body<AdminPriceTierInput>(res));
      await audit(req, {
        action: 'price_tier.upsert',
        entityType: 'WholesalePriceTier',
        entityId: tier.id,
      });
      res.status(201).json({ data: tier });
    },
  );

  router.delete('/price-tiers/:id', requireRole('ADMIN'), async (req, res) => {
    const tier = await admin.deletePriceTier(req.params.id!);
    await audit(req, {
      action: 'price_tier.delete',
      entityType: 'WholesalePriceTier',
      entityId: tier.id,
    });
    res.json({ data: { success: true } });
  });

  // ── Inventory ───────────────────────────────────────────────
  router.put(
    '/variants/:id/inventory',
    validate({ body: adminInventoryInputSchema }),
    async (req, res) => {
      const inventory = await admin.updateInventory(req.params.id!, body<AdminInventoryInput>(res));
      await audit(req, {
        action: 'inventory.update',
        entityType: 'Inventory',
        entityId: inventory.id,
        metadata: { after: { quantityOnHand: inventory.quantityOnHand } },
      });
      res.json({ data: inventory });
    },
  );

  // ── Images ──────────────────────────────────────────────────
  router.post('/products/:id/images', upload.single('image'), async (req, res) => {
    if (!req.file) throw HttpError.badRequest('An image file is required (field name: image)');
    const check = validateImageUpload(req.file.buffer, req.file.mimetype);
    if (!check.valid) throw HttpError.badRequest(check.reason);
    const product = await admin.getProductAdmin(req.params.id!);
    const storageKey = `products/${product.id}/${randomKey('img')}.${check.ext}`;
    const stored = await storage.put(storageKey, req.file.buffer, req.file.mimetype);
    const variantId =
      typeof req.body.variantId === 'string' && req.body.variantId ? req.body.variantId : undefined;
    const image = await admin.registerImage(product.id, {
      storageKey: stored.storageKey,
      url: stored.url,
      altText: typeof req.body.altText === 'string' ? req.body.altText : undefined,
      variantId,
    });
    await audit(req, { action: 'image.upload', entityType: 'ProductImage', entityId: image.id });
    res.status(201).json({ data: image });
  });

  router.patch('/images/:id', validate({ body: adminImageUpdateSchema }), async (req, res) => {
    const image = await admin.updateImage(req.params.id!, body<AdminImageUpdate>(res));
    await audit(req, { action: 'image.update', entityType: 'ProductImage', entityId: image.id });
    res.json({ data: image });
  });

  router.delete('/images/:id', requireRole('ADMIN'), async (req, res) => {
    const image = await admin.deleteImage(req.params.id!);
    await storage.delete(image.storageKey);
    await audit(req, { action: 'image.delete', entityType: 'ProductImage', entityId: image.id });
    res.json({ data: { success: true } });
  });

  // ── Store settings: delivery fees, estimates, COD commitment ──
  router.get('/settings', async (_req, res) => {
    res.json({ data: await admin.getStoreSettings() });
  });

  router.put(
    '/settings/delivery',
    requireRole('ADMIN'),
    validate({ body: deliverySettingsSchema }),
    async (req, res) => {
      const settings = await admin.updateDeliverySettings(body<DeliverySettingsInput>(res));
      await audit(req, {
        action: 'settings.delivery_update',
        entityType: 'StoreSettings',
        entityId: String(settings.id),
      });
      res.json({ data: settings });
    },
  );

  return router;
}
