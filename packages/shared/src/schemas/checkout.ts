import { z } from 'zod';
import { PAYMENT_OPTIONS } from '../constants/enums.js';

/** Nigeria's 36 states plus the FCT, for delivery-address validation. */
export const NIGERIAN_STATES = [
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'Gombe',
  'Imo',
  'Jigawa',
  'Kaduna',
  'Kano',
  'Katsina',
  'Kebbi',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Sokoto',
  'Taraba',
  'Yobe',
  'Zamfara',
  'FCT',
] as const;

export const nigerianStateSchema = z.enum(NIGERIAN_STATES);

export const DELIVERY_METHODS = ['STANDARD', 'EXPRESS', 'STORE_PICKUP'] as const;
export const deliveryMethodSchema = z.enum(DELIVERY_METHODS);

export const paymentOptionSchema = z.enum(PAYMENT_OPTIONS);

export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'DELIVERED',
  'CANCELLED',
  'FAILED',
] as const;
export const orderStatusSchema = z.enum(ORDER_STATUSES);

export const ORDER_PAYMENT_STATUSES = [
  'UNPAID',
  'COMMITMENT_PAID',
  'PAID',
  'FAILED',
  'PARTIALLY_REFUNDED',
  'REFUNDED',
] as const;
export const orderPaymentStatusSchema = z.enum(ORDER_PAYMENT_STATUSES);

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9\s-]{7,20}$/, 'Invalid phone number');

/** Delivery address supplied at checkout (or saved-address shape). */
export const checkoutAddressSchema = z.object({
  recipientName: z.string().trim().min(1).max(120),
  phone: phoneSchema,
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(1).max(100),
  state: nigerianStateSchema,
  lga: z.string().trim().max(100).optional(),
  landmark: z.string().trim().max(200).optional(),
  deliveryInstructions: z.string().trim().max(500).optional(),
});
export type CheckoutAddressInput = z.infer<typeof checkoutAddressSchema>;

/** Contact details captured at checkout — never silently overwrite the profile. */
export const checkoutContactSchema = z.object({
  fullName: z.string().trim().min(1).max(160),
  email: z
    .string()
    .trim()
    .email()
    .max(320)
    .transform((v) => v.toLowerCase()),
  phone: phoneSchema,
});
export type CheckoutContactInput = z.infer<typeof checkoutContactSchema>;

/** Server-side quote before the customer commits. */
export const checkoutQuoteSchema = z.object({
  deliveryMethod: deliveryMethodSchema.default('STANDARD'),
  /** For zone-based delivery fees; falls back to the standard fee. */
  state: nigerianStateSchema.optional(),
  /** Optional coupon code to preview. */
  couponCode: z.string().trim().min(3).max(40).optional(),
});
export type CheckoutQuoteInput = z.infer<typeof checkoutQuoteSchema>;

/**
 * Create-order body. Prices, discounts, delivery fees and commitment percentages
 * are never accepted — they are always recomputed server-side.
 */
export const createOrderSchema = z.object({
  contact: checkoutContactSchema,
  /** Saved address id (authenticated customers) OR a full address object. */
  addressId: z.string().min(1).optional(),
  address: checkoutAddressSchema.optional(),
  deliveryMethod: deliveryMethodSchema,
  paymentOption: paymentOptionSchema,
  orderNote: z.string().trim().max(500).optional(),
  /** Optional coupon code — validated and priced server-side only. */
  couponCode: z.string().trim().min(3).max(40).optional(),
});
export type CreateOrderInput = z.infer<typeof createOrderSchema>;

/** Guest order tracking: order number + opaque access token. */
export const guestOrderAccessSchema = z.object({
  orderNumber: z.string().min(6).max(40),
  token: z.string().min(16).max(256),
});
export type GuestOrderAccessInput = z.infer<typeof guestOrderAccessSchema>;

// ── Admin / staff ────────────────────────────────────────────────

/** Allowed forward transitions for fulfilment staff. */
export const adminOrderStatusSchema = z.enum([
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'READY_FOR_PICKUP',
  'DELIVERED',
  'CANCELLED',
  'FAILED',
]);

export const adminUpdateOrderStatusSchema = z.object({
  status: adminOrderStatusSchema,
  note: z.string().trim().max(500).optional(),
});
export type AdminUpdateOrderStatusInput = z.infer<typeof adminUpdateOrderStatusSchema>;

export const adminOrderNoteSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
export type AdminOrderNoteInput = z.infer<typeof adminOrderNoteSchema>;

export const COLLECTION_CHANNELS = ['CASH', 'BANK_TRANSFER', 'POS', 'OTHER'] as const;
export const collectDeliveryBalanceSchema = z.object({
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Amount must be a decimal number'),
  channel: z.enum(COLLECTION_CHANNELS),
  note: z.string().trim().max(500).optional(),
});
export type CollectDeliveryBalanceInput = z.infer<typeof collectDeliveryBalanceSchema>;

export const adminOrderQuerySchema = z.object({
  status: orderStatusSchema.optional(),
  paymentStatus: orderPaymentStatusSchema.optional(),
  search: z.string().trim().min(1).max(80).optional(),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type AdminOrderQuery = z.infer<typeof adminOrderQuerySchema>;

export const deliverySettingsSchema = z.object({
  standardDeliveryFee: z.string().regex(/^\d+(\.\d{1,2})?$/),
  pickupFee: z.string().regex(/^\d+(\.\d{1,2})?$/),
  standardDeliveryEstimate: z.string().trim().min(1).max(80),
  expressDeliveryEstimate: z.string().trim().min(1).max(80),
  pickupEstimate: z.string().trim().min(1).max(80),
  payOnDeliveryEnabled: z.boolean(),
  podCommitmentFeePercent: z
    .string()
    .regex(/^\d{1,3}(\.\d{1,2})?$/)
    .nullable(),
  standardDeliveryEnabled: z.boolean().default(true),
  expressDeliveryEnabled: z.boolean().default(true),
  storePickupEnabled: z.boolean().default(true),
  pickupInfo: z.string().trim().max(500).nullable().optional(),
});
export type DeliverySettingsInput = z.infer<typeof deliverySettingsSchema>;

/** Dev-only simulated payment (mock provider): reference + outcome. */
export const simulatePaymentSchema = z.object({
  reference: z.string().min(6).max(128),
  outcome: z.enum(['succeeded', 'failed']).default('succeeded'),
});
export type SimulatePaymentInput = z.infer<typeof simulatePaymentSchema>;
