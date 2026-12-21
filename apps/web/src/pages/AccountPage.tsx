import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiDelete, apiPatch, apiPost } from '@/lib/api-client';
import type { Address } from '@/lib/types';
import {
  useAddresses,
  useMe,
  useRequestVerification,
  useUpdateProfile,
} from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';
import { NIGERIAN_STATES } from '@bubblerush/shared';

const inputClass =
  'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function AccountPage() {
  usePageMeta('Account', undefined, true);
  const { data: me, isLoading } = useMe();
  const { data: addresses } = useAddresses(Boolean(me));
  const updateProfile = useUpdateProfile();
  const requestVerification = useRequestVerification();
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<{
    firstName: string;
    lastName: string;
    phone: string;
  } | null>(null);
  const [addressForm, setAddressForm] = useState<Partial<Address> | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading…</p>;
  if (!me)
    return <p className="py-24 text-center text-white/60">Please sign in to view your account.</p>;

  const current = profile ?? {
    firstName: me.firstName,
    lastName: me.lastName,
    phone: me.phone ?? '',
  };

  const saveProfile = (e: FormEvent) => {
    e.preventDefault();
    updateProfile.mutate(
      { firstName: current.firstName, lastName: current.lastName, phone: current.phone || null },
      { onSuccess: () => setMessage('Profile saved') },
    );
  };

  const saveAddress = async (e: FormEvent) => {
    e.preventDefault();
    if (!addressForm) return;
    if (addressForm.id) {
      await apiPatch(`/customers/me/addresses/${addressForm.id}`, addressForm);
    } else {
      await apiPost('/customers/me/addresses', addressForm);
    }
    setAddressForm(null);
    void queryClient.invalidateQueries({ queryKey: ['addresses'] });
  };

  const removeAddress = async (id: string) => {
    await apiDelete(`/customers/me/addresses/${id}`);
    void queryClient.invalidateQueries({ queryKey: ['addresses'] });
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2">
      <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <h1 className="font-display text-2xl font-extrabold">My account</h1>
        <p className="mt-1 text-sm text-white/60">
          {me.email} · {me.role} · {me.emailVerified ? 'email verified' : 'email not verified'}
          {!me.emailVerified && (
            <button
              type="button"
              disabled={requestVerification.isPending}
              onClick={() =>
                requestVerification.mutate(undefined, {
                  onSuccess: (r) =>
                    setMessage(
                      r.devToken
                        ? 'Verification link generated (check server log in dev mode).'
                        : 'Verification email sent — check your inbox.',
                    ),
                  onError: () => setMessage('Could not send verification email.'),
                })
              }
              className="ml-2 rounded-full bg-white/10 px-3 py-0.5 text-xs text-brand-aqua-300 hover:bg-white/15"
            >
              {requestVerification.isPending ? 'Sending…' : 'Resend verification'}
            </button>
          )}
        </p>
        <form onSubmit={saveProfile} className="mt-5 flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <input
              aria-label="First name"
              required
              value={current.firstName}
              onChange={(e) => setProfile({ ...current, firstName: e.target.value })}
              className={inputClass}
            />
            <input
              aria-label="Last name"
              required
              value={current.lastName}
              onChange={(e) => setProfile({ ...current, lastName: e.target.value })}
              className={inputClass}
            />
          </div>
          <input
            aria-label="Phone"
            value={current.phone}
            onChange={(e) => setProfile({ ...current, phone: e.target.value })}
            placeholder="Phone"
            className={inputClass}
          />
          <button
            type="submit"
            className="self-start rounded-full bg-brand-gradient px-5 py-2 text-sm font-semibold"
          >
            Save profile
          </button>
          {message && <p className="text-sm text-brand-aqua-300">{message}</p>}
        </form>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-bold">Saved addresses</h2>
          <button
            type="button"
            onClick={() =>
              setAddressForm({ recipientName: '', phone: '', line1: '', city: '', state: '' })
            }
            className="rounded-full bg-white/10 px-4 py-1.5 text-sm hover:bg-white/15"
          >
            + Add address
          </button>
        </div>
        <ul className="mt-4 flex flex-col gap-3">
          {addresses?.map((a) => (
            <li key={a.id} className="rounded-xl border border-white/10 p-3 text-sm">
              <div className="flex justify-between">
                <p className="font-semibold">
                  {a.label ?? a.recipientName}
                  {a.isDefault && <span className="ml-2 text-xs text-brand-aqua-300">default</span>}
                </p>
                <div className="flex gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setAddressForm(a)}
                    className="text-brand-aqua-300 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => void removeAddress(a.id)}
                    className="text-brand-neon-pink hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
              <p className="mt-1 text-white/70">
                {a.recipientName} · {a.phone}
                <br />
                {a.line1}
                {a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state}
              </p>
            </li>
          ))}
          {addresses?.length === 0 && <p className="text-sm text-white/50">No addresses saved.</p>}
        </ul>

        {addressForm && (
          <form
            onSubmit={saveAddress}
            className="mt-4 flex flex-col gap-2 rounded-xl border border-brand-aqua-400/30 p-4"
          >
            <input
              required
              placeholder="Recipient name"
              value={addressForm.recipientName ?? ''}
              onChange={(e) => setAddressForm({ ...addressForm, recipientName: e.target.value })}
              className={inputClass}
            />
            <input
              required
              placeholder="Phone"
              value={addressForm.phone ?? ''}
              onChange={(e) => setAddressForm({ ...addressForm, phone: e.target.value })}
              className={inputClass}
            />
            <input
              required
              placeholder="Address line 1"
              value={addressForm.line1 ?? ''}
              onChange={(e) => setAddressForm({ ...addressForm, line1: e.target.value })}
              className={inputClass}
            />
            <input
              placeholder="Address line 2"
              value={addressForm.line2 ?? ''}
              onChange={(e) => setAddressForm({ ...addressForm, line2: e.target.value })}
              className={inputClass}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="City"
                value={addressForm.city ?? ''}
                onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                className={inputClass}
              />
              <select
                required
                value={addressForm.state ?? ''}
                onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                className={inputClass}
              >
                <option value="">Select state</option>
                {NIGERIAN_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s === 'FCT' ? 'Abuja (FCT)' : s}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-white/70">
              <input
                type="checkbox"
                checked={Boolean(addressForm.isDefault)}
                onChange={(e) => setAddressForm({ ...addressForm, isDefault: e.target.checked })}
              />
              Default address
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className="rounded-full bg-brand-gradient px-5 py-2 text-sm font-semibold"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setAddressForm(null)}
                className="rounded-full bg-white/10 px-5 py-2 text-sm"
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
