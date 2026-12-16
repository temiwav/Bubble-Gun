import { useQuery } from '@tanstack/react-query';
import type { HealthStatus } from '@bubblerush/shared';
import { apiGet } from '@/lib/api-client';

export function useApiHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: () => apiGet<HealthStatus>('/health'),
    retry: false,
    staleTime: 30_000,
  });
}
