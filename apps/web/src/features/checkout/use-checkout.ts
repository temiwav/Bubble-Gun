import { useMutation, useQuery } from '@tanstack/react-query';
import { apiGet, apiPost } from '@/lib/api-client';
import type { CheckoutQuote, CreatedOrder, DeliveryMethod, PaymentStatusView } from '@/lib/types';

export function useCheckoutQuote(
  params: { deliveryMethod: DeliveryMethod; state?: string; couponCode?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: ['checkout-quote', params],
    queryFn: () => apiPost<CheckoutQuote>('/checkout/quote', params),
    enabled,
    staleTime: 0,
    retry: false,
  });
}

export function useCreateOrder() {
  return useMutation({
    mutationFn: (input: unknown) => apiPost<CreatedOrder>('/checkout', input),
  });
}

/** Poll the verified payment status for the result page. */
export function usePaymentStatus(reference: string | null) {
  return useQuery({
    queryKey: ['payment-status', reference],
    queryFn: () =>
      apiGet<PaymentStatusView>(`/payments/status?reference=${encodeURIComponent(reference!)}`),
    enabled: Boolean(reference),
    refetchInterval: (query) => (query.state.data?.status === 'PENDING' ? 4_000 : false),
  });
}

/** Dev-only: drive the mock provider's simulate endpoint. */
export function useSimulatePayment() {
  return useMutation({
    mutationFn: (input: { reference: string; outcome: 'succeeded' | 'failed' }) =>
      apiPost('/payments/simulate', input),
  });
}
