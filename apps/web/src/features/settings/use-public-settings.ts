import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api-client';

export type PublicSettings = {
  storeName: string;
  tagline: string | null;
  storeDescription: string | null;
  logoUrl: string | null;
  websiteUrl: string | null;
  currency: string;
  currencySymbol: string;
  timezone: string;
  maintenanceMode: boolean;
  businessEmail: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  whatsappNumber: string | null;
  supportHours: string | null;
  businessAddress: string | null;
  instagramUrl: string | null;
  facebookUrl: string | null;
  tiktokUrl: string | null;
  xUrl: string | null;
  youtubeUrl: string | null;
  pickupInfo: string | null;
  standardDeliveryEnabled: boolean;
  expressDeliveryEnabled: boolean;
  storePickupEnabled: boolean;
  fullOnlinePaymentEnabled: boolean;
  payOnDeliveryEnabled: boolean;
  podCommitmentFeePercent: string | null;
};

export function usePublicSettings() {
  return useQuery({
    queryKey: ['public-settings'],
    queryFn: () => apiGet<PublicSettings>('/settings/public'),
    staleTime: 60_000,
  });
}
