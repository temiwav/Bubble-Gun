import type { Prisma, PrismaClient } from '@prisma/client';
import type {
  AdminCategoryInput,
  AdminImageUpdate,
  AdminInventoryInput,
  AdminPriceTierInput,
  AdminProductInput,
  AdminVariantInput,
} from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';
import { randomSuffix } from '../../lib/tokens.js';

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 140);
}

export function createAdminService(db: PrismaClient) {
  async function uniqueSlug(base: string, scope: 'product' | 'category'): Promise<string> {
    const exists = (slug: string) =>
      scope === 'product'
        ? db.product.findUnique({ where: { slug } })
        : db.category.findUnique({ where: { slug } });
    let candidate = base;
    while (await exists(candidate)) {
      candidate = `${base}-${randomSuffix()}`;
    }
    return candidate;
  }

  // ── Categories ──────────────────────────────────────────────
  async function createCategory(input: AdminCategoryInput) {
    const slug = await uniqueSlug(input.slug ?? slugify(input.name), 'category');
    return db.category.create({ data: { ...input, slug } });
  }

  async function updateCategory(id: string, input: Partial<AdminCategoryInput>) {
    const existing = await db.category.findUnique({ where: { id } });
    if (!existing) throw HttpError.notFound('Category not found');
    if (input.parentId === id) throw HttpError.badRequest('A category cannot be its own parent');
    return db.category.update({ where: { id }, data: input });
  }

  // ── Products ────────────────────────────────────────────────
  async function listProductsAdmin(query: {
    page: number;
    pageSize: number;
    search?: string;
    status?: string;
  }) {
    const status =
      query.status === 'DRAFT' || query.status === 'ACTIVE' || query.status === 'ARCHIVED'
        ? query.status
        : undefined;
    const where: Prisma.ProductWhereInput = {
      ...(query.search ? { name: { contains: query.search, mode: 'insensitive' as const } } : {}),
      ...(status ? { status } : {}),
    };
    const [total, items] = await db.$transaction([
      db.product.count({ where }),
      db.product.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: {
          category: { select: { id: true, name: true, slug: true } },
          images: { orderBy: { sortOrder: 'asc' } },
          priceTiers: { orderBy: { minQuantity: 'asc' } },
          variants: { include: { inventory: true }, orderBy: { createdAt: 'asc' } },
        },
      }),
    ]);
    return {
      items,
      total,
      page: query.page,
      pageSize: query.pageSize,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async function getProductAdmin(id: string) {
    const product = await db.product.findUnique({
      where: { id },
      include: {
        category: true,
        images: { orderBy: { sortOrder: 'asc' } },
        priceTiers: { orderBy: { minQuantity: 'asc' } },
        variants: { include: { inventory: true, images: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!product) throw HttpError.notFound('Product not found');
    return product;
  }

  async function createProduct(input: AdminProductInput) {
    const slug = await uniqueSlug(input.slug ?? slugify(input.name), 'product');
    if (input.categoryId) {
      const category = await db.category.findUnique({ where: { id: input.categoryId } });
      if (!category) throw HttpError.badRequest('Category does not exist');
    }
    return db.product.create({
      data: {
        ...input,
        slug,
        // Every product needs at least one variant; create a default one.
        variants: {
          create: {
            sku: `${slug.toUpperCase().replace(/-/g, '')}-STD`,
            name: 'Standard',
            isDefault: true,
            inventory: { create: { quantityOnHand: 0 } },
          },
        },
      },
      include: { variants: { include: { inventory: true } } },
    });
  }

  async function updateProduct(id: string, input: Partial<AdminProductInput>) {
    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) throw HttpError.notFound('Product not found');
    if (input.categoryId) {
      const category = await db.category.findUnique({ where: { id: input.categoryId } });
      if (!category) throw HttpError.badRequest('Category does not exist');
    }
    return db.product.update({ where: { id }, data: input });
  }

  /** Archive instead of delete — order history references products. */
  async function archiveProduct(id: string) {
    const existing = await db.product.findUnique({ where: { id } });
    if (!existing) throw HttpError.notFound('Product not found');
    return db.product.update({ where: { id }, data: { status: 'ARCHIVED' } });
  }

  // ── Variants ────────────────────────────────────────────────
  async function createVariant(productId: string, input: AdminVariantInput) {
    await getProductAdmin(productId);
    const skuTaken = await db.productVariant.findUnique({ where: { sku: input.sku } });
    if (skuTaken) throw HttpError.conflict('SKU already in use');
    return db.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.productVariant.updateMany({ where: { productId }, data: { isDefault: false } });
      }
      return tx.productVariant.create({
        data: { ...input, productId, inventory: { create: { quantityOnHand: 0 } } },
        include: { inventory: true },
      });
    });
  }

  async function updateVariant(variantId: string, input: Partial<AdminVariantInput>) {
    const variant = await db.productVariant.findUnique({ where: { id: variantId } });
    if (!variant) throw HttpError.notFound('Variant not found');
    if (input.sku && input.sku !== variant.sku) {
      const skuTaken = await db.productVariant.findUnique({ where: { sku: input.sku } });
      if (skuTaken) throw HttpError.conflict('SKU already in use');
    }
    const { sku, name, options, priceOverride, weightGrams, isDefault, isActive } = input;
    return db.$transaction(async (tx) => {
      if (isDefault) {
        await tx.productVariant.updateMany({
          where: { productId: variant.productId },
          data: { isDefault: false },
        });
      }
      return tx.productVariant.update({
        where: { id: variantId },
        data: { sku, name, options, priceOverride, weightGrams, isDefault, isActive },
      });
    });
  }

  // ── Wholesale tiers ─────────────────────────────────────────
  async function upsertPriceTier(productId: string, input: AdminPriceTierInput) {
    await getProductAdmin(productId);
    return db.wholesalePriceTier.upsert({
      where: { productId_minQuantity: { productId, minQuantity: input.minQuantity } },
      create: { ...input, productId },
      update: { unitPrice: input.unitPrice, label: input.label },
    });
  }

  async function deletePriceTier(tierId: string) {
    const tier = await db.wholesalePriceTier.findUnique({ where: { id: tierId } });
    if (!tier) throw HttpError.notFound('Price tier not found');
    await db.wholesalePriceTier.delete({ where: { id: tierId } });
    return tier;
  }

  // ── Inventory ───────────────────────────────────────────────
  async function updateInventory(variantId: string, input: AdminInventoryInput) {
    const variant = await db.productVariant.findUnique({ where: { id: variantId } });
    if (!variant) throw HttpError.notFound('Variant not found');
    return db.inventory.upsert({
      where: { variantId },
      create: {
        variantId,
        quantityOnHand: input.quantityOnHand,
        lowStockThreshold: input.lowStockThreshold,
      },
      update: { quantityOnHand: input.quantityOnHand, lowStockThreshold: input.lowStockThreshold },
    });
  }

  // ── Images ──────────────────────────────────────────────────
  async function registerImage(
    productId: string,
    image: {
      storageKey: string;
      url: string;
      altText?: string;
      variantId?: string;
      width?: number;
      height?: number;
    },
  ) {
    await getProductAdmin(productId);
    const max = await db.productImage.aggregate({
      where: { productId },
      _max: { sortOrder: true },
    });
    return db.productImage.create({
      data: { ...image, productId, sortOrder: (max._max.sortOrder ?? -1) + 1 },
    });
  }

  async function updateImage(imageId: string, input: AdminImageUpdate) {
    const image = await db.productImage.findUnique({ where: { id: imageId } });
    if (!image) throw HttpError.notFound('Image not found');
    return db.productImage.update({ where: { id: imageId }, data: input });
  }

  async function deleteImage(imageId: string) {
    const image = await db.productImage.findUnique({ where: { id: imageId } });
    if (!image) throw HttpError.notFound('Image not found');
    await db.productImage.delete({ where: { id: imageId } });
    return image;
  }

  // ── Store settings (delivery fees, estimates, COD) ────────────
  async function getStoreSettings() {
    return getStoreSettingsRow(db);
  }

  async function updateDeliverySettings(input: {
    standardDeliveryFee: string;
    pickupFee: string;
    standardDeliveryEstimate: string;
    expressDeliveryEstimate: string;
    pickupEstimate: string;
    payOnDeliveryEnabled: boolean;
    podCommitmentFeePercent: string | null;
    standardDeliveryEnabled: boolean;
    expressDeliveryEnabled: boolean;
    storePickupEnabled: boolean;
    pickupInfo?: string | null;
  }) {
    const settings = await getStoreSettingsRow(db);
    return db.storeSettings.update({
      where: { id: settings.id },
      data: {
        standardDeliveryFee: input.standardDeliveryFee,
        pickupFee: input.pickupFee,
        standardDeliveryEstimate: input.standardDeliveryEstimate,
        expressDeliveryEstimate: input.expressDeliveryEstimate,
        pickupEstimate: input.pickupEstimate,
        payOnDeliveryEnabled: input.payOnDeliveryEnabled,
        podCommitmentFeePercent: input.podCommitmentFeePercent,
        standardDeliveryEnabled: input.standardDeliveryEnabled,
        expressDeliveryEnabled: input.expressDeliveryEnabled,
        storePickupEnabled: input.storePickupEnabled,
        pickupInfo: input.pickupInfo ?? undefined,
      },
    });
  }

  return {
    createCategory,
    updateCategory,
    listProductsAdmin,
    getProductAdmin,
    createProduct,
    updateProduct,
    archiveProduct,
    createVariant,
    updateVariant,
    upsertPriceTier,
    deletePriceTier,
    updateInventory,
    registerImage,
    updateImage,
    deleteImage,
    getStoreSettings,
    updateDeliverySettings,
  };
}

/** Store settings singleton — created with defaults on first read. */
export async function getStoreSettingsRow(db: PrismaClient) {
  const existing = await db.storeSettings.findFirst();
  if (existing) return existing;
  return db.storeSettings.create({ data: {} });
}

export type AdminService = ReturnType<typeof createAdminService>;
