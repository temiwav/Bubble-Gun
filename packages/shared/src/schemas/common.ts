import { z } from 'zod';

/** Money is exchanged as a decimal string in major units (e.g. "75000.00"), never floats or kobo. */
export const moneySchema = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,2})?$/, 'Must be a non-negative amount with at most 2 decimal places');

export const idSchema = z.string().min(1).max(64);

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Minimum purchase quantity configured per product by an administrator. */
export const minOrderQuantitySchema = z.coerce.number().int().min(1).max(100_000);
