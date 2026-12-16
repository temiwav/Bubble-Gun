import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api-client';
import type { OrderListResponse, OrderView } from '@/lib/types';

export function useOrders(page = 1) {
  return useQuery({
    queryKey: ['orders', page],
    queryFn: () => apiGet<OrderListResponse>(`/orders?page=${page}`),
  });
}

export function useOrder(orderNumber: string) {
  return useQuery({
    queryKey: ['order', orderNumber],
    queryFn: () => apiGet<OrderView>(`/orders/${encodeURIComponent(orderNumber)}`),
    retry: false,
  });
}

/** Guest tracking via order number + access token. */
export function useTrackOrder(orderNumber: string | null, token: string | null) {
  return useQuery({
    queryKey: ['track-order', orderNumber, token],
    queryFn: () =>
      apiGet<OrderView>(
        `/orders/track?orderNumber=${encodeURIComponent(orderNumber!)}&token=${encodeURIComponent(token!)}`,
      ),
    enabled: Boolean(orderNumber && token),
    retry: false,
  });
}

// ── Admin / staff ────────────────────────────────────────────────

export type AdminOrderFilters = {
  status?: string;
  paymentStatus?: string;
  search?: string;
  page?: number;
};

export function useAdminOrders(filters: AdminOrderFilters) {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.paymentStatus) params.set('paymentStatus', filters.paymentStatus);
  if (filters.search) params.set('search', filters.search);
  params.set('page', String(filters.page ?? 1));
  return useQuery({
    queryKey: ['admin-orders', filters],
    queryFn: () => apiGet<OrderListResponse>(`/admin/orders?${params}`),
  });
}

export function useAdminOrder(idOrNumber: string) {
  return useQuery({
    queryKey: ['admin-order', idOrNumber],
    queryFn: () =>
      apiGet<OrderView & { notes?: { id: string; body: string; createdAt: string }[] }>(
        `/admin/orders/${encodeURIComponent(idOrNumber)}`,
      ),
  });
}

export function useUpdateOrderStatus(idOrNumber: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { status: string; note?: string }) =>
      apiPost<OrderView>(`/admin/orders/${encodeURIComponent(idOrNumber)}/status`, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-order', idOrNumber] });
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

export function useCollectDeliveryBalance(idOrNumber: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { amount: string; channel: string; note?: string }) =>
      apiPost(`/admin/orders/${encodeURIComponent(idOrNumber)}/balance-collection`, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-order', idOrNumber] });
      void qc.invalidateQueries({ queryKey: ['admin-orders'] });
    },
  });
}

export function useAddOrderNote(idOrNumber: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      apiPost(`/admin/orders/${encodeURIComponent(idOrNumber)}/notes`, { body }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['admin-order', idOrNumber] }),
  });
}
