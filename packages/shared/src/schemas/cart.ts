import { z } from 'zod';
import { idSchema } from './common.js';

export const addCartItemSchema = z.object({
  variantId: idSchema,
  quantity: z.coerce.number().int().min(1).max(100_000),
});
export type AddCartItemInput = z.infer<typeof addCartItemSchema>;

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(0).max(100_000), // 0 removes the item
});
export type UpdateCartItemInput = z.infer<typeof updateCartItemSchema>;

/** Guest wishlist merge payload: product ids saved while signed out. */
export const wishlistMergeSchema = z.object({
  productIds: z.array(idSchema).max(500),
});
export type WishlistMergeInput = z.infer<typeof wishlistMergeSchema>;
