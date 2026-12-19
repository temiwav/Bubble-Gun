import { useEffect, useState } from 'react';
import { NIGERIAN_STATES, formatNaira } from '@bubblerush/shared';
import { apiPut } from '@/lib/api-client';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  useStoreSettings,
  useUpdateBusinessSettings,
  useDeliveryZones,
  useUpsertZone,
  useDeleteZone,
} from '@/features/admin/use-management';
import { useSaveSettingsSection } from '@/features/admin/use-integrations';
import { Link } from 'react-router-dom';
import { Card, Loading, btnDanger, btnPrimary, inputCls } from '@/components/admin/ui';

export function AdminSettingsPage() {
  const { data: s, isLoading } = useStoreSettings();
  const update = useUpdateBusinessSettings();
  const saveGeneral = useSaveSettingsSection('general');
  const saveContact = useSaveSettingsSection('contact');
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (s) setForm({ ...s });
  }, [s]);

  if (isLoading || !s) return <Loading />;
  const f = form as Required<typeof s>;
  const set = (k: string, v: unknown) => setForm({ ...form, [k]: v });
  const bool = (k: string) => Boolean(f[k as keyof typeof f]);
  const save = <T,>(body: T, mut: { mutate: (v: T, o?: object) => void }) =>
    mut.mutate(body, {
      onSuccess: () => {
        setSaved('Saved');
        setError('');
        setTimeout(() => setSaved(''), 2000);
      },
      onError: (e: unknown) => setError((e as Error).message),
    });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-3xl font-extrabold">Settings</h1>
        {saved && <span className="text-sm text-brand-aqua-300">{saved}</span>}
        <Link to="/admin/integrations" className="ml-auto text-sm text-brand-aqua-300 hover:underline">
          Integrations →
        </Link>
      </div>
      {error && (
        <p className="rounded-lg bg-rose-500/15 px-4 py-2 text-sm text-rose-300">{error}</p>
      )}

      <Card title="Business">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-white/60">
            Business name
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.storeName}
              onChange={(e) => set('storeName', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Tagline
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.tagline ?? ''}
              onChange={(e) => set('tagline', e.target.value || null)}
            />
          </label>
          <label className="text-xs text-white/60">
            Contact email
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.supportEmail ?? ''}
              onChange={(e) => set('supportEmail', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Contact phone
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.supportPhone ?? ''}
              onChange={(e) => set('supportPhone', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Business address
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.businessAddress ?? ''}
              onChange={(e) => set('businessAddress', e.target.value || null)}
            />
          </label>
          <label className="text-xs text-white/60">
            Logo URL
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.logoUrl ?? ''}
              onChange={(e) => set('logoUrl', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Order number prefix
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.orderNumberPrefix}
              onChange={(e) => set('orderNumberPrefix', e.target.value.toUpperCase())}
            />
          </label>
          <label className="text-xs text-white/60">
            Low-stock threshold
            <input
              className={`${inputCls} mt-1 w-full`}
              type="number"
              value={f.defaultLowStockThreshold}
              onChange={(e) => set('defaultLowStockThreshold', Number(e.target.value))}
            />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {(
            [
              ['fullOnlinePaymentEnabled', 'Full online payment'],
              ['payOnDeliveryEnabled', 'Pay on Delivery'],
              ['notifyOrderPlaced', 'Notify: order placed'],
              ['notifyPaymentConfirmed', 'Notify: payment confirmed'],
              ['notifyOrderFulfilled', 'Notify: fulfilment'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={bool(k)} onChange={(e) => set(k, e.target.checked)} />{' '}
              {label}
            </label>
          ))}
        </div>
        <label className="mt-4 block w-48 text-xs text-white/60">
          COD commitment %
          <input
            className={`${inputCls} mt-1 w-full`}
            value={f.podCommitmentFeePercent ?? ''}
            onChange={(e) => set('podCommitmentFeePercent', e.target.value || null)}
          />
        </label>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={bool('maintenanceMode')}
              onChange={(e) => set('maintenanceMode', e.target.checked)}
            />
            Maintenance mode
          </label>
          <span className="text-xs text-white/40">Timezone: Africa/Lagos · Currency: NGN (₦)</span>
          <button
            type="button"
            className={btnPrimary}
            disabled={saveGeneral.isPending}
            onClick={() =>
              save(
                {
                  storeName: f.storeName,
                  tagline: f.tagline,
                  storeDescription: f.storeDescription,
                  logoUrl: f.logoUrl,
                  websiteUrl: f.websiteUrl,
                  currency: 'NGN',
                  currencySymbol: '₦',
                  timezone: 'Africa/Lagos',
                  maintenanceMode: bool('maintenanceMode'),
                },
                saveGeneral,
              )
            }
          >
            Save storefront
          </button>
        </div>
        <button
          type="button"
          className={`${btnPrimary} mt-4`}
          disabled={update.isPending}
          onClick={() =>
            save(
              {
                storeName: f.storeName,
                tagline: f.tagline,
                supportEmail: f.supportEmail,
                supportPhone: f.supportPhone,
                businessAddress: f.businessAddress,
                logoUrl: f.logoUrl,
                defaultMinOrderQuantity: f.defaultMinOrderQuantity,
                defaultLowStockThreshold: f.defaultLowStockThreshold,
                orderNumberPrefix: f.orderNumberPrefix,
                fullOnlinePaymentEnabled: f.fullOnlinePaymentEnabled,
                payOnDeliveryEnabled: f.payOnDeliveryEnabled,
                podCommitmentFeePercent: f.podCommitmentFeePercent,
                standardDeliveryEnabled: f.standardDeliveryEnabled,
                expressDeliveryEnabled: f.expressDeliveryEnabled,
                storePickupEnabled: f.storePickupEnabled,
                pickupInfo: f.pickupInfo,
                notifyOrderPlaced: f.notifyOrderPlaced,
                notifyPaymentConfirmed: f.notifyPaymentConfirmed,
                notifyOrderFulfilled: f.notifyOrderFulfilled,
              },
              update,
            )
          }
        >
          Save business settings
        </button>
      </Card>

      <Card title="Contact & social media">
        <p className="mb-3 text-xs text-white/50">
          Empty fields are hidden on the storefront automatically.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['storeDescription', 'Store description'],
              ['websiteUrl', 'Website URL'],
              ['businessEmail', 'Business email'],
              ['supportEmail', 'Support email'],
              ['supportPhone', 'Support phone'],
              ['whatsappNumber', 'WhatsApp number'],
              ['supportHours', 'Support hours'],
              ['businessAddress', 'Business address'],
              ['instagramUrl', 'Instagram URL'],
              ['facebookUrl', 'Facebook URL'],
              ['tiktokUrl', 'TikTok URL'],
              ['xUrl', 'X / Twitter URL'],
              ['youtubeUrl', 'YouTube URL'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="text-xs text-white/60">
              {label}
              <input
                className={`${inputCls} mt-1 w-full`}
                value={(f[k] as string) ?? ''}
                onChange={(e) => set(k, e.target.value)}
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className={`${btnPrimary} mt-4`}
          disabled={saveContact.isPending}
          onClick={() =>
            save(
              {
                storeDescription: (f.storeDescription as string) || null,
                websiteUrl: (f.websiteUrl as string) || null,
                businessEmail: (f.businessEmail as string) || null,
                supportEmail: (f.supportEmail as string) || null,
                supportPhone: (f.supportPhone as string) || null,
                whatsappNumber: (f.whatsappNumber as string) || null,
                supportHours: (f.supportHours as string) || null,
                businessAddress: (f.businessAddress as string) || null,
                instagramUrl: (f.instagramUrl as string) || null,
                facebookUrl: (f.facebookUrl as string) || null,
                tiktokUrl: (f.tiktokUrl as string) || null,
                xUrl: (f.xUrl as string) || null,
                youtubeUrl: (f.youtubeUrl as string) || null,
              },
              saveContact,
            )
          }
        >
          Save contact settings
        </button>
      </Card>
    </div>
  );
}

export function AdminDeliveryPage() {
  const { data: s, isLoading } = useStoreSettings();
  const { data: zones } = useDeliveryZones();
  const upsertZone = useUpsertZone();
  const deleteZone = useDeleteZone();
  const qc = useQueryClient();
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [zone, setZone] = useState({ state: 'Lagos', deliveryFee: '', isActive: true });
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (s) setForm({ ...s });
  }, [s]);

  const saveDelivery = useMutation({
    mutationFn: (v: unknown) => apiPut('/admin/settings/delivery', v),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin', 'settings'] });
      setSaved('Saved');
      setTimeout(() => setSaved(''), 2000);
    },
    onError: (e: unknown) => setError((e as Error).message),
  });

  if (isLoading || !s) return <Loading />;
  const f = form as Required<typeof s>;
  const set = (k: string, v: unknown) => setForm({ ...form, [k]: v });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-3xl font-extrabold">Delivery</h1>
        {saved && <span className="text-sm text-brand-aqua-300">{saved}</span>}
      </div>
      {error && (
        <p className="rounded-lg bg-rose-500/15 px-4 py-2 text-sm text-rose-300">{error}</p>
      )}

      <Card title="Delivery methods">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-white/60">
            Standard fee (₦)
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.standardDeliveryFee}
              onChange={(e) => set('standardDeliveryFee', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Pickup fee (₦)
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.pickupFee}
              onChange={(e) => set('pickupFee', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Express fee<p className="mt-2 text-sm text-white/50">2× standard automatically</p>
          </label>
          <label className="text-xs text-white/60">
            Standard estimate
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.standardDeliveryEstimate}
              onChange={(e) => set('standardDeliveryEstimate', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Express estimate
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.expressDeliveryEstimate}
              onChange={(e) => set('expressDeliveryEstimate', e.target.value)}
            />
          </label>
          <label className="text-xs text-white/60">
            Pickup estimate
            <input
              className={`${inputCls} mt-1 w-full`}
              value={f.pickupEstimate}
              onChange={(e) => set('pickupEstimate', e.target.value)}
            />
          </label>
        </div>
        <label className="mt-3 block text-xs text-white/60">
          Pickup instructions
          <input
            className={`${inputCls} mt-1 w-full`}
            value={f.pickupInfo ?? ''}
            onChange={(e) => set('pickupInfo', e.target.value || null)}
          />
        </label>
        <div className="mt-4 flex flex-wrap gap-4 text-sm">
          {(
            [
              ['standardDeliveryEnabled', 'Standard'],
              ['expressDeliveryEnabled', 'Express'],
              ['storePickupEnabled', 'Store pickup'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(f[k])}
                onChange={(e) => set(k, e.target.checked)}
              />{' '}
              {label}
            </label>
          ))}
        </div>
        <button
          type="button"
          className={`${btnPrimary} mt-4`}
          disabled={saveDelivery.isPending}
          onClick={() =>
            saveDelivery.mutate({
              standardDeliveryFee: f.standardDeliveryFee,
              pickupFee: f.pickupFee,
              standardDeliveryEstimate: f.standardDeliveryEstimate,
              expressDeliveryEstimate: f.expressDeliveryEstimate,
              pickupEstimate: f.pickupEstimate,
              pickupInfo: f.pickupInfo,
              standardDeliveryEnabled: f.standardDeliveryEnabled,
              expressDeliveryEnabled: f.expressDeliveryEnabled,
              storePickupEnabled: f.storePickupEnabled,
              payOnDeliveryEnabled: f.payOnDeliveryEnabled,
              podCommitmentFeePercent: f.podCommitmentFeePercent,
            })
          }
        >
          Save delivery settings
        </button>
      </Card>

      <Card title="Delivery zones (per-state fees)">
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="text-xs text-white/60">
            State
            <select
              className={`${inputCls} mt-1`}
              value={zone.state}
              onChange={(e) => setZone({ ...zone, state: e.target.value })}
            >
              {NIGERIAN_STATES.map((st) => (
                <option key={st}>{st}</option>
              ))}
            </select>
          </label>
          <label className="text-xs text-white/60">
            Fee (₦)
            <input
              className={`${inputCls} mt-1 w-32`}
              value={zone.deliveryFee}
              onChange={(e) => setZone({ ...zone, deliveryFee: e.target.value })}
            />
          </label>
          <button
            type="button"
            className={btnPrimary}
            disabled={!zone.deliveryFee || upsertZone.isPending}
            onClick={() => upsertZone.mutate(zone)}
          >
            Save zone
          </button>
        </div>
        {!zones || zones.length === 0 ? (
          <p className="text-sm text-white/50">
            No zones configured — the standard fee applies everywhere.
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-white/50">
              <tr>
                <th className="py-2">State</th>
                <th>Standard fee</th>
                <th>Active</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => (
                <tr key={z.id} className="border-t border-white/5">
                  <td className="py-2">{z.state}</td>
                  <td>{formatNaira(z.deliveryFee)}</td>
                  <td>{z.isActive ? 'Yes' : 'No'}</td>
                  <td className="text-right">
                    <button
                      type="button"
                      className={`${btnDanger} px-3 py-1 text-xs`}
                      onClick={() => deleteZone.mutate(z.state)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
