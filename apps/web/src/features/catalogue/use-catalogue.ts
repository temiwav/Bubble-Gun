import { useQuery } from '@tanstack/react-query';
import type { ProductListQuery } from '@bubblerush/shared';
import { apiGet } from '@/lib/api-client';
import type { Category, ProductDetail, ProductListResponse } from '@/lib/types';

export function useCategories() {
  return useQuery({
    queryKey: ['categories'],
    queryFn: () => apiGet<Category[]>('/catalogue/categories'),
    staleTime: 5 * 60_000,
  });
}

export function useProducts(
  query: Omit<ProductListQuery, 'page' | 'pageSize'> & { page: number; pageSize: number },
) {
  const params = new URLSearchParams();
  if (query.search) params.set('search', query.search);
  if (query.category) params.set('category', query.category);
  if (query.sort) params.set('sort', query.sort);
  if (query.featured) params.set('featured', 'true');
  if (query.minPrice) params.set('minPrice', query.minPrice);
  if (query.maxPrice) params.set('maxPrice', query.maxPrice);
  params.set('page', String(query.page));
  params.set('pageSize', String(query.pageSize));
  return useQuery({
    queryKey: ['products', params.toString()],
    queryFn: () => apiGet<ProductListResponse>(`/catalogue/products?${params}`),
    placeholderData: (prev) => prev,
  });
}

export function useProduct(slug: string | undefined) {
  return useQuery({
    queryKey: ['product', slug],
    queryFn: () => apiGet<ProductDetail>(`/catalogue/products/${slug}`),
    enabled: Boolean(slug),
  });
}
