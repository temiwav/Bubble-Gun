import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiGet, apiPatch, apiPost, apiPut, apiUpload } from '@/lib/api-client';
import type { Category } from '@/lib/types';

export interface AdminProductVariant {
  id: string;
  sku: string;
  name: string;
  options: Record<string, string>;
  priceOverride: string | null;
  weightGrams: number | null;
  isDefault: boolean;
  isActive: boolean;
  inventory: {
    quantityOnHand: number;
    quantityReserved: number;
    lowStockThreshold: number | null;
  } | null;
}

export interface AdminProduct {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'ARCHIVED';
  basePrice: string;
  compareAtPrice: string | null;
  minOrderQuantity: number;
  isFeatured: boolean;
  categoryId: string | null;
  category: { id: string; name: string; slug: string } | null;
  images: {
    id: string;
    url: string;
    altText: string | null;
    sortOrder: number;
    variantId: string | null;
  }[];
  priceTiers: { id: string; minQuantity: number; unitPrice: string; label: string | null }[];
  variants: AdminProductVariant[];
}

export interface AdminProductListResponse {
  items: AdminProduct[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export function useAdminProducts(params: { page: number; search?: string; status?: string }) {
  const q = new URLSearchParams({ page: String(params.page), pageSize: '20' });
  if (params.search) q.set('search', params.search);
  if (params.status) q.set('status', params.status);
  return useQuery({
    queryKey: ['admin-products', q.toString()],
    queryFn: () => apiGet<AdminProductListResponse>(`/admin/products?${q}`),
    placeholderData: (prev) => prev,
  });
}

export function useAdminProduct(id: string | undefined) {
  return useQuery({
    queryKey: ['admin-product', id],
    queryFn: () => apiGet<AdminProduct>(`/admin/products/${id}`),
    enabled: Boolean(id),
  });
}

export function useAdminCategories() {
  return useQuery({
    queryKey: ['admin-categories'],
    queryFn: () => apiGet<Category[]>('/admin/categories'),
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['admin-products'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-product'] });
    void queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
    void queryClient.invalidateQueries({ queryKey: ['products'] });
    void queryClient.invalidateQueries({ queryKey: ['categories'] });
    void queryClient.invalidateQueries({ queryKey: ['product'] });
  };
}

export function useAdminMutations() {
  const invalidate = useInvalidate();
  const useWrap = <A, R>(fn: (args: A) => Promise<R>) =>
    useMutation({ mutationFn: fn, onSuccess: invalidate });

  return {
    createProduct: useWrap((data: unknown) => apiPost<AdminProduct>('/admin/products', data)),
    updateProduct: useWrap(({ id, data }: { id: string; data: unknown }) =>
      apiPatch<AdminProduct>(`/admin/products/${id}`, data),
    ),
    archiveProduct: useWrap((id: string) => apiDelete(`/admin/products/${id}`)),
    createCategory: useWrap((data: unknown) => apiPost('/admin/categories', data)),
    updateCategory: useWrap(({ id, data }: { id: string; data: unknown }) =>
      apiPatch(`/admin/categories/${id}`, data),
    ),
    createVariant: useWrap(({ productId, data }: { productId: string; data: unknown }) =>
      apiPost(`/admin/products/${productId}/variants`, data),
    ),
    updateVariant: useWrap(({ id, data }: { id: string; data: unknown }) =>
      apiPatch(`/admin/variants/${id}`, data),
    ),
    upsertTier: useWrap(({ productId, data }: { productId: string; data: unknown }) =>
      apiPost(`/admin/products/${productId}/price-tiers`, data),
    ),
    deleteTier: useWrap((id: string) => apiDelete(`/admin/price-tiers/${id}`)),
    updateInventory: useWrap(({ variantId, data }: { variantId: string; data: unknown }) =>
      apiPut(`/admin/variants/${variantId}/inventory`, data),
    ),
    uploadImage: useWrap(({ productId, form }: { productId: string; form: FormData }) =>
      apiUpload(`/admin/products/${productId}/images`, form),
    ),
    updateImage: useWrap(({ id, data }: { id: string; data: unknown }) =>
      apiPatch(`/admin/images/${id}`, data),
    ),
    deleteImage: useWrap((id: string) => apiDelete(`/admin/images/${id}`)),
  };
}
