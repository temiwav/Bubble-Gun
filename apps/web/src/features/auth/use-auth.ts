import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, RegisterInput, UpdateProfileInput } from '@bubblerush/shared';
import { apiGet, apiPatch, apiPost } from '@/lib/api-client';
import type { Address, PublicUser } from '@/lib/types';
import { mergeGuestWishlistIntoAccount } from '@/features/wishlist/use-wishlist';

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      try {
        return await apiGet<PublicUser>('/customers/me');
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: false,
  });
}

/** After sign-in: pull guest wishlist into the account, then refresh cart & me. */
async function postLoginSync(queryClient: ReturnType<typeof useQueryClient>) {
  await mergeGuestWishlistIntoAccount().catch(() => undefined);
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['cart'] }),
    queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
    queryClient.invalidateQueries({ queryKey: ['me'] }),
  ]);
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LoginInput) => apiPost<PublicUser>('/auth/login', input),
    onSuccess: () => postLoginSync(queryClient),
  });
}

export function useRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RegisterInput) => apiPost<PublicUser>('/auth/register', input),
    onSuccess: () => postLoginSync(queryClient),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ success: boolean }>('/auth/logout'),
    onSuccess: () => {
      queryClient.setQueryData(['me'], null);
      void queryClient.invalidateQueries({ queryKey: ['cart'] });
      void queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => apiPatch<PublicUser>('/customers/me', input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['me'] }),
  });
}

export function useAddresses(enabled: boolean) {
  return useQuery({
    queryKey: ['addresses'],
    queryFn: () => apiGet<Address[]>('/customers/me/addresses'),
    enabled,
  });
}
