import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { CartView } from '@/lib/types';

export function useCart() {
  return useQuery({
    queryKey: ['cart'],
    queryFn: () => apiGet<CartView>('/cart'),
    staleTime: 10_000,
  });
}

export function useAddToCart() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { variantId: string; quantity: number }) =>
      apiPost<CartView>('/cart/items', input),
    onSuccess: (cart) => queryClient.setQueryData(['cart'], cart),
  });
}

export function useUpdateCartItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { itemId: string; quantity: number }) =>
      apiPatch<CartView>(`/cart/items/${input.itemId}`, { quantity: input.quantity }),
    onSuccess: (cart) => queryClient.setQueryData(['cart'], cart),
  });
}

export function useRemoveCartItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (itemId: string) => apiDelete<CartView>(`/cart/items/${itemId}`),
    onSuccess: (cart) => queryClient.setQueryData(['cart'], cart),
  });
}
