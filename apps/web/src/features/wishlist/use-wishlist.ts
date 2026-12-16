import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPost } from '@/lib/api-client';
import type { ProductSummary } from '@/lib/types';
import { useMe } from '@/features/auth/use-auth';

const GUEST_KEY = 'br_guest_wishlist';

/** Guest wishlist: product ids + display snapshots in localStorage. */
export interface GuestWishlistEntry {
  id: string;
  name: string;
  slug: string;
  basePrice: string;
  lowestTierPrice: string;
  imageUrl: string | null;
}

export function readGuestWishlist(): GuestWishlistEntry[] {
  try {
    return JSON.parse(localStorage.getItem(GUEST_KEY) ?? '[]') as GuestWishlistEntry[];
  } catch {
    return [];
  }
}

function writeGuestWishlist(entries: GuestWishlistEntry[]) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(entries));
}

export function isInGuestWishlist(productId: string): boolean {
  return readGuestWishlist().some((e) => e.id === productId);
}

export function toggleGuestWishlist(product: ProductSummary): boolean {
  const entries = readGuestWishlist();
  const idx = entries.findIndex((e) => e.id === product.id);
  if (idx >= 0) {
    entries.splice(idx, 1);
    writeGuestWishlist(entries);
    return false;
  }
  entries.push({
    id: product.id,
    name: product.name,
    slug: product.slug,
    basePrice: product.basePrice,
    lowestTierPrice: product.lowestTierPrice,
    imageUrl: product.images[0]?.url ?? null,
  });
  writeGuestWishlist(entries);
  return true;
}

export function removeFromGuestWishlist(productId: string) {
  writeGuestWishlist(readGuestWishlist().filter((e) => e.id !== productId));
}

export function useRemoveFromWishlist() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (productId: string) => {
      if (!me) {
        removeFromGuestWishlist(productId);
        return;
      }
      await apiDelete(`/wishlist/items/${productId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });
}

/** Called after login/register: pushes guest ids to the server wishlist, then clears. */
export async function mergeGuestWishlistIntoAccount() {
  const ids = readGuestWishlist().map((e) => e.id);
  if (ids.length === 0) return;
  await apiPost('/auth/wishlist/merge', { productIds: ids });
  writeGuestWishlist([]);
}

export function useWishlist() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: ['wishlist', me?.id ?? 'guest'],
    queryFn: async (): Promise<GuestWishlistEntry[]> => {
      if (!me) return readGuestWishlist();
      const products =
        await apiGet<(ProductSummary & { images?: ProductSummary['images'] })[]>('/wishlist');
      return products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        basePrice: p.basePrice,
        lowestTierPrice: p.lowestTierPrice,
        imageUrl: p.images?.[0]?.url ?? null,
      }));
    },
  });
}

export function useToggleWishlist() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (product: ProductSummary): Promise<boolean> => {
      if (!me) return toggleGuestWishlist(product);
      const saved = await apiGet<(ProductSummary & { id: string })[]>('/wishlist').then((list) =>
        list.some((p) => p.id === product.id),
      );
      if (saved) {
        await apiDelete(`/wishlist/items/${product.id}`);
        return false;
      }
      await apiPost(`/wishlist/items/${product.id}`);
      return true;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wishlist'] }),
  });
}
