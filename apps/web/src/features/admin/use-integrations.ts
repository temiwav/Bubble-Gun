import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiPost, apiPut } from '@/lib/api-client';

export type IntegrationView = {
  provider: 'supabase' | 'resend' | 'bachs' | 'google';
  enabled: boolean;
  environment: string;
  config: Record<string, unknown>;
  secrets: Record<string, boolean>;
  lastTestedAt: string | null;
  lastTestOk: boolean | null;
  lastTestMessage: string | null;
  lastWebhookAt: string | null;
};

type TestResult = { ok: boolean; message: string; integration: IntegrationView };

export function useIntegrations() {
  return useQuery({
    queryKey: ['admin', 'integrations'],
    queryFn: () => apiGet<IntegrationView[]>('/admin/integrations'),
  });
}

function invalidate(qc: ReturnType<typeof useQueryClient>) {
  void qc.invalidateQueries({ queryKey: ['admin', 'integrations'] });
}

export function useSaveSupabaseConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { projectUrl: string; anonKey?: string }) =>
      apiPut<IntegrationView>('/admin/integrations/supabase/config', input),
    onSuccess: () => invalidate(qc),
  });
}

export function useSaveSecrets(provider: 'supabase' | 'resend' | 'bachs') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (secrets: Record<string, string>) =>
      apiPut<IntegrationView>(`/admin/integrations/${provider}/secrets`, { secrets }),
    onSuccess: () => invalidate(qc),
  });
}

export function useSaveResendConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      senderName: string;
      senderEmail: string;
      supportEmail: string;
      websiteUrl: string;
    }) => apiPut<IntegrationView>('/admin/integrations/resend/config', input),
    onSuccess: () => invalidate(qc),
  });
}

export function useSaveBachsConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { environment: 'sandbox' | 'live'; checkoutEnabled: boolean }) =>
      apiPut<IntegrationView>('/admin/integrations/bachs/config', input),
    onSuccess: () => invalidate(qc),
  });
}

export function useSaveGoogleConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { clientId: string }) =>
      apiPut<IntegrationView>('/admin/integrations/google/config', input),
    onSuccess: () => invalidate(qc),
  });
}

export function useTestIntegration(provider: 'supabase' | 'bachs' | 'google') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<TestResult>(`/admin/integrations/${provider}/test`),
    onSuccess: () => invalidate(qc),
  });
}

export function useTestResend() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (testRecipient?: string) =>
      apiPost<TestResult>('/admin/integrations/resend/test', { testRecipient }),
    onSuccess: () => invalidate(qc),
  });
}

// ── Store settings ──────────────────────────────────────────────

export type AdminSettings = Record<string, unknown> & {
  storeName: string;
  tagline: string | null;
};

export function useAdminSettings() {
  return useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => apiGet<AdminSettings>('/admin/settings'),
  });
}

export function useSaveSettingsSection(section: 'general' | 'contact' | 'wholesale') {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: Record<string, unknown>) =>
      apiPut<Record<string, unknown>>(`/admin/settings/${section}`, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
      void qc.invalidateQueries({ queryKey: ['public-settings'] });
    },
  });
}
