/** API response shapes shared across web features (kept structural; validated server-side). */

export interface PublicUser {
  id: string;
  email: string;
  phone: string | null;
  firstName: string;
  lastName: string;
  role: 'CUSTOMER' | 'STAFF' | 'ADMIN';
  customerType: 'INDIVIDUAL' | 'WHOLESALE';
  businessName: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface Address {
  id: string;
  label: string | null;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  lga: string | null;
  postalCode: string | null;
  isDefault: boolean;
}

export interface ProductImage {
  id: string;
  url: string;
  altText: string | null;
  variantId?: string | null;
}

export interface PriceTier {
  minQuantity: number;
  unitPrice: string;
  label: string | null;
}

export interface ProductSummary {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: string;
  category: { id: string; name: string; slug: string } | null;
  basePrice: string;
  compareAtPrice: string | null;
  lowestTierPrice: string;
  minOrderQuantity: number;
  isFeatured: boolean;
  isNew: boolean;
  images: ProductImage[];
  priceTiers: PriceTier[];
  stockAvailable: number;
  inStock: boolean;
  badges: string[];
  variantCount: number;
}

export interface ProductVariantDetail {
  id: string;
  sku: string;
  name: string;
  options: Record<string, string>;
  priceOverride: string | null;
  isDefault: boolean;
  stockAvailable: number;
  images: ProductImage[];
}

export interface ProductDetail extends ProductSummary {
  variants: ProductVariantDetail[];
}

export interface ProductListResponse {
  items: ProductSummary[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  imageUrl: string | null;
  parentId: string | null;
  productCount: number;
  isActive?: boolean;
  sortOrder?: number;
}

export interface CartItem {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  productSlug: string;
  variantName: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
  combinedProductQuantity: number;
  unitPrice: string;
  baseUnitPrice: string;
  appliedTierMinQuantity: number | null;
  nextTier: { minQuantity: number; unitPrice: string; quantityNeeded: number } | null;
  lineTotal: string;
  minOrderQuantity: number;
  meetsMinimumQuantity: boolean;
  stockAvailable: number;
  inStock: boolean;
}

export interface CartView {
  id: string;
  items: CartItem[];
  itemCount: number;
  productCount: number;
  subtotal: string;
  total: string;
  valid: boolean;
}

// ── Checkout & orders ───────────────────────────────────────────

export type DeliveryMethod = 'STANDARD' | 'EXPRESS' | 'STORE_PICKUP';
export type PaymentOption = 'FULL_ONLINE' | 'PAY_ON_DELIVERY';

export interface CheckoutQuote {
  currency: string;
  deliveryMethod: DeliveryMethod;
  deliveryEstimate: string;
  deliveryFee: string;
  subtotal: string;
  discountTotal: string;
  coupon: { code: string; discountAmount: string } | null;
  couponError: string | null;
  deliveryMethods?: { STANDARD: boolean; EXPRESS: boolean; STORE_PICKUP: boolean };
  total: string;
  itemCount: number;
  valid: boolean;
  items: {
    variantId: string;
    quantity: number;
    unitPrice: string;
    lineTotal: string;
    meetsMinimumQuantity: boolean;
    inStock: boolean;
  }[];
  paymentOptions: {
    fullOnline: boolean;
    payOnDelivery: {
      enabled: boolean;
      commitmentFeePercent: string | null;
      commitmentFeeAmount: string | null;
      balanceOnDelivery: string | null;
      disabledReason: string | null;
    };
  };
}

export interface OrderItemView {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  variantName: string;
  sku: string;
  quantity: number;
  unitPrice: string;
  lineTotal: string;
}

export interface PaymentView {
  id: string;
  reference: string;
  provider: 'BACHS' | 'OFFLINE';
  purpose: 'FULL_PAYMENT' | 'COMMITMENT_FEE' | 'DELIVERY_BALANCE';
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'EXPIRED';
  amount: string;
  currency: string;
  checkoutUrl: string | null;
  collectionChannel: string | null;
  paidAt: string | null;
  createdAt: string;
}

export interface OrderStatusEvent {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
  actor: { firstName: string; lastName: string } | null;
}

export interface OrderDeliveryView {
  status: string;
  trackingReference: string | null;
  carrier: string | null;
  dispatchedAt: string | null;
  deliveredAt: string | null;
}

export interface OrderView {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentOption: PaymentOption;
  currency: string;
  email: string;
  phone: string | null;
  shippingAddress: {
    fullName?: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string | null;
    city: string;
    state: string;
    lga?: string | null;
    landmark?: string | null;
    deliveryInstructions?: string | null;
  };
  deliveryMethod: DeliveryMethod;
  deliveryFee: string;
  deliveryEstimate: string | null;
  subtotal: string;
  total: string;
  amountDueOnline: string;
  amountDueOnDelivery: string;
  commitmentFeePercent: string | null;
  commitmentFeeAmount: string | null;
  customerNote: string | null;
  placedAt: string;
  items: OrderItemView[];
  payments: PaymentView[];
  delivery: OrderDeliveryView | null;
  statusHistory: OrderStatusEvent[];
}

export interface OrderListItem {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentOption: PaymentOption;
  total: string;
  amountDueOnDelivery: string;
  itemCount: number;
  placedAt: string;
}

export interface OrderListResponse {
  items: OrderListItem[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface CreatedOrder {
  order: OrderView;
  checkoutUrl: string;
  guestAccessToken?: string;
}

export interface PaymentStatusView {
  reference: string;
  status: PaymentView['status'];
  paidAt: string | null;
  order: { orderNumber: string; status: string; paymentStatus: string };
}
