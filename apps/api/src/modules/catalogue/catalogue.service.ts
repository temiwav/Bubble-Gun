import type { PrismaClient, Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import type { ProductListQuery } from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';

export const PRODUCT_INCLUDE = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: { sortOrder: 'asc' as const } },
  priceTiers: { orderBy: { minQuantity: 'asc' as const } },
  variants: {
    where: { isActive: true },
    orderBy: { createdAt: 'asc' as const },
    include: { inventory: true, images: { orderBy: { sortOrder: 'asc' as const } } },
  },
} satisfies Prisma.ProductInclude;

export type ProductWithIncludes = Prisma.ProductGetPayload<{ include: typeof PRODUCT_INCLUDE }>;

export function summarizeProduct(product: ProductWithIncludes) {
  const lowestTier = product.priceTiers.at(-1);
  const stockAvailable = product.variants.reduce(
    (sum, v) =>
      sum + Math.max(0, (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0)),
    0,
  );
  const effectiveLow = lowestTier ? lowestTier.unitPrice : product.basePrice;
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    status: product.status,
    category: product.category,
    basePrice: product.basePrice.toString(),
    compareAtPrice: product.compareAtPrice?.toString() ?? null,
    lowestTierPrice: effectiveLow.toString(),
    minOrderQuantity: product.minOrderQuantity,
    isFeatured: product.isFeatured,
    isNew: Date.now() - product.createdAt.getTime() < 30 * 24 * 60 * 60 * 1000,
    images: product.images.map((img) => ({
      id: img.id,
      url: img.url,
      altText: img.altText,
      variantId: img.variantId,
    })),
    priceTiers: product.priceTiers.map((t) => ({
      minQuantity: t.minQuantity,
      unitPrice: t.unitPrice.toString(),
      label: t.label,
    })),
    stockAvailable,
    inStock: stockAvailable >= product.minOrderQuantity,
    badges: [
      product.isFeatured ? 'FEATURED' : null,
      Date.now() - product.createdAt.getTime() < 30 * 24 * 60 * 60 * 1000 ? 'NEW' : null,
      product.compareAtPrice && new Decimal(product.compareAtPrice).gt(product.basePrice)
        ? 'SALE'
        : null,
      stockAvailable === 0 ? 'OUT_OF_STOCK' : null,
    ].filter(Boolean),
    variantCount: product.variants.length,
  };
}

export function createCatalogueService(db: PrismaClient) {
  async function listProducts(query: ProductListQuery) {
    const where: Prisma.ProductWhereInput = { status: 'ACTIVE' };
    if (query.search) {
      where.OR = [
        { name: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
        { variants: { some: { sku: { contains: query.search, mode: 'insensitive' } } } },
      ];
    }
    if (query.category) {
      where.category = { slug: query.category };
    }
    if (query.featured) where.isFeatured = true;
    if (query.minPrice || query.maxPrice) {
      where.basePrice = {
        ...(query.minPrice ? { gte: query.minPrice } : {}),
        ...(query.maxPrice ? { lte: query.maxPrice } : {}),
      };
    }

    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === 'price_asc'
        ? [{ basePrice: 'asc' }]
        : query.sort === 'price_desc'
          ? [{ basePrice: 'desc' }]
          : query.sort === 'name_asc'
            ? [{ name: 'asc' }]
            : query.sort === 'featured'
              ? [{ isFeatured: 'desc' }, { createdAt: 'desc' }]
              : [{ createdAt: 'desc' }];

    const [total, products] = await db.$transaction([
      db.product.count({ where }),
      db.product.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        include: PRODUCT_INCLUDE,
      }),
    ]);

    return {
      items: products.map(summarizeProduct),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
    };
  }

  async function getProduct(slug: string) {
    const product = await db.product.findUnique({ where: { slug }, include: PRODUCT_INCLUDE });
    if (!product || product.status !== 'ACTIVE') throw HttpError.notFound('Product not found');
    return {
      ...summarizeProduct(product),
      variants: product.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        name: v.name,
        options: v.options,
        priceOverride: v.priceOverride?.toString() ?? null,
        isDefault: v.isDefault,
        stockAvailable: Math.max(
          0,
          (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
        ),
        images: v.images.map((img) => ({ id: img.id, url: img.url, altText: img.altText })),
      })),
    };
  }

  async function listCategories() {
    const categories = await db.category.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        _count: { select: { products: { where: { status: 'ACTIVE' } } } },
        children: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    return categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      parentId: c.parentId,
      productCount: c._count.products,
    }));
  }

  return { listProducts, getProduct, listCategories };
}

export type CatalogueService = ReturnType<typeof createCatalogueService>;
