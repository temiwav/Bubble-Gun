import { z } from 'zod';
import { idSchema, minOrderQuantitySchema, moneySchema, paginationQuerySchema } from './common.js';

export const PRODUCT_SORTS = ['newest', 'price_asc', 'price_desc', 'name_asc', 'featured'] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];

/** Public catalogue query: search + category filter + sort + pagination. */
export const productListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
  category: z.string().trim().max(120).optional(), // category slug
  sort: z.enum(PRODUCT_SORTS).default('newest'),
  featured: z.coerce.boolean().optional(),
  minPrice: moneySchema.optional(),
  maxPrice: moneySchema.optional(),
});
export type ProductListQuery = z.infer<typeof productListQuerySchema>;

const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(160)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase kebab-case');

export const adminCategoryInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  slug: slugSchema.optional(),
  description: z.string().trim().max(2000).optional(),
  parentId: idSchema.nullable().optional(),
  imageUrl: z.string().url().max(500).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
});
export type AdminCategoryInput = z.infer<typeof adminCategoryInputSchema>;

export const productStatusSchema = z.enum(['DRAFT', 'ACTIVE', 'ARCHIVED']);

export const adminVariantInputSchema = z.object({
  sku: z.string().trim().min(1).max(80),
  name: z.string().trim().min(1).max(160),
  options: z.record(z.string(), z.string()).default({}),
  priceOverride: moneySchema.nullable().optional(),
  weightGrams: z.coerce.number().int().min(0).nullable().optional(),
  isDefault: z.boolean().default(false),
  isActive: z.boolean().default(true),
});
export type AdminVariantInput = z.infer<typeof adminVariantInputSchema>;

export const adminPriceTierInputSchema = z.object({
  minQuantity: z.coerce.number().int().min(2).max(1_000_000),
  unitPrice: moneySchema,
  label: z.string().trim().max(80).optional(),
});
export type AdminPriceTierInput = z.infer<typeof adminPriceTierInputSchema>;

export const adminProductInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  slug: slugSchema.optional(),
  description: z.string().trim().max(10000).optional(),
  categoryId: idSchema.nullable().optional(),
  basePrice: moneySchema,
  compareAtPrice: moneySchema.nullable().optional(),
  minOrderQuantity: minOrderQuantitySchema.default(1),
  isFeatured: z.boolean().default(false),
  status: productStatusSchema.default('DRAFT'),
});
export type AdminProductInput = z.infer<typeof adminProductInputSchema>;

export const adminInventoryInputSchema = z.object({
  quantityOnHand: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).nullable().optional(),
});
export type AdminInventoryInput = z.infer<typeof adminInventoryInputSchema>;

export const adminImageUpdateSchema = z.object({
  altText: z.string().trim().max(300).nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  variantId: idSchema.nullable().optional(),
});
export type AdminImageUpdate = z.infer<typeof adminImageUpdateSchema>;
