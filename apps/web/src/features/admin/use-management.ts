import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from '@/lib/api-client';

// Shared response shapes (server returns { data }).
export interface DashboardData {
  totals: {
    totalOrders: number;
    grossSales: string;
    collectedPayments: string;
    outstandingCodBalances: string;
    refundedAmount: string;
    totalCustomers: number;
    totalProducts: number;
    lowStockCount: number;
    outOfStockCount: number;
    collectedToday: string;
    pendingRefunds: number;
  };
  ordersByStatus: {
    pending: number;
    confirmed: number;
    processing: number;
    delivered: number;
    cancelled: number;
  };
  recentOrders: {
    orderNumber: string;
    email: string;
    total: string;
    status: string;
    paymentStatus: string;
    placedAt: string;
  }[];
  recentPayments: {
    reference: string;
    provider: string;
    purpose: string;
    status: string;
    amount: string;
    paidAt: string | null;
    order: { orderNumber: string };
  }[];
  bestSellers: { productId: string; productName: string; quantity: number; revenue: string }[];
  salesTrend: { day: string; orders: number; revenue: string }[];
}

export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface InventoryRow {
  variantId: string;
  sku: string;
  productName: string;
  productId: string;
  variantName: string;
  quantityOnHand: number;
  quantityReserved: number;
  available: number;
  lowStockThreshold: number | null;
  isLow: boolean;
  isOut: boolean;
}

export interface CustomerRow {
  id: string;
  email: string;
  phone: string | null;
  name: string;
  customerType: string;
  isActive: boolean;
  emailVerified: boolean;
  registeredAt: string;
  orderCount: number;
  totalSpent: string;
  outstandingBalance: string;
}

export interface PaymentRow {
  id: string;
  reference: string;
  provider: string;
  purpose: string;
  status: string;
  amount: string;
  currency: string;
  amountRefunded: string;
  collectionChannel: string | null;
  collectedAt: string | null;
  paidAt: string | null;
  createdAt: string;
  order: { orderNumber: string; email: string };
}

export interface RefundRow {
  id: string;
  reference: string;
  amount: string;
  status: string;
  reason: string | null;
  createdAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  order: { orderNumber: string; email: string };
  payment: { reference: string; purpose: string };
  requestedBy: { email: string } | null;
  reviewedBy: { email: string } | null;
}

export interface StaffRow {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: 'STAFF' | 'MANAGER' | 'ADMIN';
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AuditLogRow {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: unknown;
  ipAddress: string | null;
  createdAt: string;
  actor: { email: string; firstName: string; lastName: string; role: string } | null;
}

export interface StoreSettings {
  storeName: string;
  tagline: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  businessAddress: string | null;
  logoUrl: string | null;
  defaultMinOrderQuantity: number;
  defaultLowStockThreshold: number;
  orderNumberPrefix: string;
  fullOnlinePaymentEnabled: boolean;
  payOnDeliveryEnabled: boolean;
  podCommitmentFeePercent: string | null;
  standardDeliveryEnabled: boolean;
  expressDeliveryEnabled: boolean;
  storePickupEnabled: boolean;
  pickupInfo: string | null;
  notifyOrderPlaced: boolean;
  notifyPaymentConfirmed: boolean;
  notifyOrderFulfilled: boolean;
  standardDeliveryFee: string;
  pickupFee: string;
  standardDeliveryEstimate: string;
  expressDeliveryEstimate: string;
  pickupEstimate: string;
  storeDescription?: string | null;
  websiteUrl?: string | null;
  businessEmail?: string | null;
  whatsappNumber?: string | null;
  supportHours?: string | null;
  instagramUrl?: string | null;
  facebookUrl?: string | null;
  tiktokUrl?: string | null;
  xUrl?: string | null;
  youtubeUrl?: string | null;
  currencySymbol?: string | null;
  timezone?: string;
  maintenanceMode?: boolean;
  minCommitmentFee?: string | null;
  currency?: string;
}

export interface DeliveryZone {
  id: string;
  state: string;
  deliveryFee: string;
  isActive: boolean;
}

export interface DiscountRow {
  id: string;
  name: string;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT';
  value: string;
  scope: 'STORE' | 'CATEGORY' | 'PRODUCT';
  isActive: boolean;
  startsAt: string;
  endsAt: string | null;
  product: { name: string } | null;
  category: { name: string } | null;
}

export interface CouponRow {
  id: string;
  code: string;
  description: string | null;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT';
  value: string;
  minOrderAmount: string | null;
  maxDiscountAmount: string | null;
  usageLimit: number | null;
  usageLimitPerUser: number | null;
  timesRedeemed: number;
  startsAt: string;
  endsAt: string | null;
  isActive: boolean;
}

const qs = (params: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') q.set(k, String(v));
  }
  const s = q.toString();
  return s ? `?${s}` : '';
};

export function useDashboard(range: string, from?: string, to?: string) {
  return useQuery({
    queryKey: ['admin', 'dashboard', range, from, to],
    queryFn: () => apiGet<DashboardData>(`/admin/dashboard${qs({ range, from, to })}`),
  });
}

export function useInventory(q: { page: number; filter: string; search?: string }) {
  return useQuery({
    queryKey: ['admin', 'inventory', q],
    queryFn: () => apiGet<Paged<InventoryRow>>(`/admin/inventory${qs(q)}`),
  });
}

export function useAdjustInventory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { variantId: string; delta: number; reason: string; note?: string }) =>
      apiPost(`/admin/inventory/${v.variantId}/adjust`, {
        delta: v.delta,
        reason: v.reason,
        note: v.note,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'inventory'] }),
  });
}

export function useCustomers(q: { page: number; search?: string }) {
  return useQuery({
    queryKey: ['admin', 'customers', q],
    queryFn: () => apiGet<Paged<CustomerRow>>(`/admin/customers${qs(q)}`),
  });
}

export interface CustomerDetail {
  id: string;
  email: string;
  phone: string | null;
  firstName: string;
  lastName: string;
  customerType: string;
  businessName: string | null;
  isActive: boolean;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  addresses: {
    id: string;
    recipientName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    isDefault: boolean;
  }[];
  orders: {
    orderNumber: string;
    total: string;
    status: string;
    paymentStatus: string;
    amountDueOnDelivery: string;
    placedAt: string;
  }[];
  stats: { orderCount: number; totalSpent: string; outstandingBalance: string };
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: ['admin', 'customers', id],
    queryFn: () => apiGet<CustomerDetail>(`/admin/customers/${id}`),
  });
}

export function usePayments(q: {
  page: number;
  status?: string;
  purpose?: string;
  search?: string;
  from?: string;
  to?: string;
}) {
  return useQuery({
    queryKey: ['admin', 'payments', q],
    queryFn: () => apiGet<Paged<PaymentRow>>(`/admin/payments${qs(q)}`),
  });
}

export interface PaymentDetail extends PaymentRow {
  providerChargeId: string | null;
  providerReference: string | null;
  failureReason: string | null;
  collectedBy: { email: string } | null;
  refunds: {
    id: string;
    amount: string;
    status: string;
    reason: string | null;
    createdAt: string;
    requestedBy: { email: string } | null;
  }[];
  events: {
    providerEventId: string;
    type: string;
    signatureValid: boolean;
    processingError: string | null;
    receivedAt: string;
  }[];
}

export function usePayment(id: string | null) {
  return useQuery({
    queryKey: ['admin', 'payments', id],
    queryFn: () => apiGet<PaymentDetail>(`/admin/payments/${id}`),
    enabled: Boolean(id),
  });
}

export function useRefunds(q: { page: number; status?: string }) {
  return useQuery({
    queryKey: ['admin', 'refunds', q],
    queryFn: () => apiGet<Paged<RefundRow>>(`/admin/refunds${qs(q)}`),
  });
}

export function useRequestRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { paymentId: string; amount: string; reason: string }) =>
      apiPost('/admin/refunds', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'refunds'] }),
  });
}

export function useReviewRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; decision: 'APPROVE' | 'REJECT'; note?: string }) =>
      apiPost(`/admin/refunds/${v.id}/review`, { decision: v.decision, note: v.note }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'refunds'] }),
  });
}

export function useStaffList(q: { page: number; search?: string }) {
  return useQuery({
    queryKey: ['admin', 'staff', q],
    queryFn: () => apiGet<Paged<StaffRow>>(`/admin/staff${qs(q)}`),
  });
}

export function useCreateStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: unknown) => apiPost('/admin/staff', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'staff'] }),
  });
}

export function useUpdateStaff() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: string; role?: string; isActive?: boolean }) =>
      apiPatch(`/admin/staff/${v.id}`, { role: v.role, isActive: v.isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'staff'] }),
  });
}

export function useAuditLogs(q: { page: number; entityType?: string; action?: string }) {
  return useQuery({
    queryKey: ['admin', 'audit', q],
    queryFn: () => apiGet<Paged<AuditLogRow>>(`/admin/audit-logs${qs(q)}`),
  });
}

export function useStoreSettings() {
  return useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => apiGet<StoreSettings>('/admin/settings'),
  });
}

export function useUpdateBusinessSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: unknown) => apiPut('/admin/settings/business', v),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'settings'] }),
  });
}

export function useDeliveryZones() {
  return useQuery({
    queryKey: ['admin', 'delivery-zones'],
    queryFn: () => apiGet<DeliveryZone[]>('/admin/delivery-zones'),
  });
}

export function useUpsertZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { state: string; deliveryFee: string; isActive: boolean }) =>
      apiPut(`/admin/delivery-zones/${encodeURIComponent(v.state)}`, {
        deliveryFee: v.deliveryFee,
        isActive: v.isActive,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'delivery-zones'] }),
  });
}

export function useDeleteZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (state: string) => apiDelete(`/admin/delivery-zones/${encodeURIComponent(state)}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'delivery-zones'] }),
  });
}

export function useDiscounts() {
  return useQuery({
    queryKey: ['admin', 'discounts'],
    queryFn: () => apiGet<DiscountRow[]>('/admin/promotions/discounts'),
  });
}

export function useCoupons() {
  return useQuery({
    queryKey: ['admin', 'coupons'],
    queryFn: () => apiGet<CouponRow[]>('/admin/promotions/coupons'),
  });
}

export function useSaveDiscount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; data: unknown }) =>
      v.id
        ? apiPatch(`/admin/promotions/discounts/${v.id}`, v.data)
        : apiPost('/admin/promotions/discounts', v.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'discounts'] }),
  });
}

export function useSaveCoupon() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id?: string; data: unknown }) =>
      v.id
        ? apiPatch(`/admin/promotions/coupons/${v.id}`, v.data)
        : apiPost('/admin/promotions/coupons', v.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin', 'coupons'] }),
  });
}

export function reportUrl(report: string, range: string, from?: string, to?: string) {
  return `/api/v1/admin/reports${qs({ report, range, from, to })}`;
}
