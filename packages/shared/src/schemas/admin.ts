import { z } from 'zod';
import { moneySchema, paginationQuerySchema } from './common.js';
import { nigerianStateSchema } from './checkout.js';

/** Discounts/promotions (non-coupon): percentage or fixed, store/category/product scope. */
export const discountInputSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    value: moneySchema.refine((v) => Number(v) > 0, 'Value must be positive'),
    scope: z.enum(['STORE', 'CATEGORY', 'PRODUCT']),
    categoryId: z.string().min(1).optional(),
    productId: z.string().min(1).optional(),
    startsAt: z.string().datetime({ offset: true }).or(z.string().date()),
    endsAt: z.string().datetime({ offset: true }).or(z.string().date()).nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (d) => d.type !== 'PERCENTAGE' || (Number(d.value) > 0 && Number(d.value) <= 100),
    'Percentage must be between 0 and 100',
  )
  .refine(
    (d) => d.scope !== 'CATEGORY' || Boolean(d.categoryId),
    'categoryId required for CATEGORY scope',
  )
  .refine(
    (d) => d.scope !== 'PRODUCT' || Boolean(d.productId),
    'productId required for PRODUCT scope',
  );
export type DiscountInput = z.infer<typeof discountInputSchema>;

/** Coupon codes entered by customers at checkout. */
export const couponInputSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, dashes and underscores only')
      .transform((v) => v.toUpperCase()),
    description: z.string().trim().max(300).optional(),
    type: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']),
    value: moneySchema.refine((v) => Number(v) > 0, 'Value must be positive'),
    minOrderAmount: moneySchema.nullable().optional(),
    maxDiscountAmount: moneySchema.nullable().optional(),
    usageLimit: z.number().int().min(1).max(1_000_000).nullable().optional(),
    usageLimitPerUser: z.number().int().min(1).max(10_000).nullable().optional(),
    startsAt: z.string().datetime({ offset: true }).or(z.string().date()),
    endsAt: z.string().datetime({ offset: true }).or(z.string().date()).nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .refine(
    (d) => d.type !== 'PERCENTAGE' || (Number(d.value) > 0 && Number(d.value) <= 100),
    'Percentage must be between 0 and 100',
  );
export type CouponInput = z.infer<typeof couponInputSchema>;

/** Customer-supplied coupon code at checkout. */
export const couponCodeSchema = z
  .string()
  .trim()
  .min(3)
  .max(40)
  .transform((v) => v.toUpperCase());

// ── Inventory ────────────────────────────────────────────────────

export const INVENTORY_ADJUST_REASONS = [
  'RESTOCK',
  'DAMAGED',
  'LOST',
  'COUNT_CORRECTION',
  'RETURNED',
  'OTHER',
] as const;

export const inventoryAdjustSchema = z.object({
  /** Signed change to quantity_on_hand; never larger in magnitude than needed. */
  delta: z
    .number()
    .int()
    .min(-1_000_000)
    .max(1_000_000)
    .refine((d) => d !== 0, 'Delta must be non-zero'),
  reason: z.enum(INVENTORY_ADJUST_REASONS),
  note: z.string().trim().max(500).optional(),
});
export type InventoryAdjustInput = z.infer<typeof inventoryAdjustSchema>;

export const inventoryQuerySchema = paginationQuerySchema.extend({
  filter: z.enum(['all', 'low', 'out']).default('all'),
  search: z.string().trim().max(120).optional(),
});
export type InventoryQuery = z.infer<typeof inventoryQuerySchema>;

// ── Staff & roles ────────────────────────────────────────────────

export const STAFF_ROLES = ['STAFF', 'MANAGER', 'ADMIN'] as const;
export const staffRoleSchema = z.enum(STAFF_ROLES);

export const createStaffSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .transform((v) => v.toLowerCase()),
  password: z.string().min(10).max(128),
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  role: staffRoleSchema,
});
export type CreateStaffInput = z.infer<typeof createStaffSchema>;

export const updateStaffSchema = z.object({
  role: staffRoleSchema.optional(),
  isActive: z.boolean().optional(),
});
export type UpdateStaffInput = z.infer<typeof updateStaffSchema>;

export const staffQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
});
export type StaffQuery = z.infer<typeof staffQuerySchema>;

// ── Customers ────────────────────────────────────────────────────

export const customerQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().max(120).optional(),
});
export type CustomerQuery = z.infer<typeof customerQuerySchema>;

// ── Refunds ──────────────────────────────────────────────────────

export const refundRequestSchema = z.object({
  paymentId: z.string().min(1),
  amount: moneySchema.refine((v) => Number(v) > 0, 'Amount must be positive'),
  reason: z.string().trim().min(1).max(500),
});
export type RefundRequestInput = z.infer<typeof refundRequestSchema>;

export const refundReviewSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  note: z.string().trim().max(500).optional(),
});
export type RefundReviewInput = z.infer<typeof refundReviewSchema>;

export const refundQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['REQUESTED', 'PROCESSING', 'SUCCEEDED', 'FAILED', 'REJECTED']).optional(),
});
export type RefundQuery = z.infer<typeof refundQuerySchema>;

// ── Finance / dashboard / reports ────────────────────────────────

export const DATE_RANGES = ['today', '7d', '30d', 'month', 'custom'] as const;
export const dashboardQuerySchema = z.object({
  range: z.enum(DATE_RANGES).default('30d'),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export const reportQuerySchema = dashboardQuerySchema.extend({
  report: z.enum([
    'sales',
    'payments',
    'cod-collections',
    'outstanding-balances',
    'refunds',
    'best-sellers',
    'low-stock',
    'customer-growth',
    'fulfilment',
  ]),
});
export type ReportQuery = z.infer<typeof reportQuerySchema>;

export const paymentQuerySchema = paginationQuerySchema.extend({
  status: z.enum(['PENDING', 'SUCCEEDED', 'FAILED', 'EXPIRED']).optional(),
  purpose: z.enum(['FULL_PAYMENT', 'COMMITMENT_FEE', 'DELIVERY_BALANCE']).optional(),
  search: z.string().trim().max(120).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type PaymentQuery = z.infer<typeof paymentQuerySchema>;

// ── Delivery zones & business settings ───────────────────────────

export const deliveryZoneInputSchema = z.object({
  state: nigerianStateSchema,
  deliveryFee: moneySchema,
  isActive: z.boolean().default(true),
});
export type DeliveryZoneInput = z.infer<typeof deliveryZoneInputSchema>;

export const businessSettingsSchema = z.object({
  storeName: z.string().trim().min(1).max(120),
  tagline: z.string().trim().max(200).nullable(),
  supportEmail: z.string().trim().email().nullable().or(z.literal('')),
  supportPhone: z.string().trim().max(30).nullable().or(z.literal('')),
  businessAddress: z.string().trim().max(300).nullable(),
  logoUrl: z.string().trim().max(500).nullable().or(z.literal('')),
  defaultMinOrderQuantity: z.number().int().min(1).max(100_000),
  defaultLowStockThreshold: z.number().int().min(0).max(1_000_000),
  orderNumberPrefix: z
    .string()
    .trim()
    .min(1)
    .max(8)
    .regex(/^[A-Z0-9-]+$/, 'Uppercase letters, digits and dashes'),
  fullOnlinePaymentEnabled: z.boolean(),
  payOnDeliveryEnabled: z.boolean(),
  podCommitmentFeePercent: z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .nullable(),
  standardDeliveryEnabled: z.boolean(),
  expressDeliveryEnabled: z.boolean(),
  storePickupEnabled: z.boolean(),
  pickupInfo: z.string().trim().max(500).nullable(),
  notifyOrderPlaced: z.boolean(),
  notifyPaymentConfirmed: z.boolean(),
  notifyOrderFulfilled: z.boolean(),
});
export type BusinessSettingsInput = z.infer<typeof businessSettingsSchema>;

// ── Audit log viewer ─────────────────────────────────────────────

export const auditLogQuerySchema = paginationQuerySchema.extend({
  entityType: z.string().trim().max(60).optional(),
  actorId: z.string().max(64).optional(),
  action: z.string().trim().max(80).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
});
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
