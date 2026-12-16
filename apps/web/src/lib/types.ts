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
