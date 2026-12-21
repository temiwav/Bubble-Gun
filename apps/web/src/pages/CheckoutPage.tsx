import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { formatNaira, NIGERIAN_STATES } from '@bubblerush/shared';
import { useCart } from '@/features/cart/use-cart';
import { useCheckoutQuote, useCreateOrder } from '@/features/checkout/use-checkout';
import { useAddresses, useMe } from '@/features/auth/use-auth';
import { ApiClientError } from '@/lib/api-client';
import type { DeliveryMethod, PaymentOption } from '@/lib/types';
import { usePageMeta } from '@/lib/use-page-meta';

const inputCls =
  'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';
const labelCls = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-white/60';

const DELIVERY_LABELS: Record<DeliveryMethod, string> = {
  STANDARD: 'Standard delivery',
  EXPRESS: 'Express delivery',
  STORE_PICKUP: 'Store pickup',
};

export function CheckoutPage() {
  usePageMeta('Checkout', undefined, true);
  const { data: cart, isLoading: cartLoading } = useCart();
  const { data: me } = useMe();
  const { data: addresses } = useAddresses(Boolean(me));
  const createOrder = useCreateOrder();

  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod>('STANDARD');
  const [paymentOption, setPaymentOption] = useState<PaymentOption>('FULL_ONLINE');
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    recipientName: '',
    recipientPhone: '',
    state: '',
    city: '',
    line1: '',
    landmark: '',
    notes: '',
  });
  const [coupon, setCoupon] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [error, setError] = useState<string | null>(null);

  const quote = useCheckoutQuote(
    { deliveryMethod, state: form.state || undefined, couponCode: appliedCoupon || undefined },
    Boolean(cart && cart.items.length > 0),
  );

  // Prefill from the profile without overwriting what the user has typed.
  useEffect(() => {
    if (me) {
      setForm((f) => ({
        ...f,
        fullName: f.fullName || `${me.firstName} ${me.lastName}`.trim(),
        email: f.email || me.email,
        phone: f.phone || me.phone || '',
      }));
    }
  }, [me]);

  // Selecting a saved address fills the delivery fields (editable afterwards).
  useEffect(() => {
    if (!selectedAddressId || !addresses) return;
    const a = addresses.find((x) => x.id === selectedAddressId);
    if (!a) return;
    setForm((f) => ({
      ...f,
      recipientName: a.recipientName,
      recipientPhone: a.phone,
      state: a.state,
      city: a.city,
      line1: a.line1,
      landmark: '',
    }));
  }, [selectedAddressId, addresses]);

  const set = (key: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const pod = quote.data?.paymentOptions.payOnDelivery;
  const canSubmit = useMemo(
    () =>
      Boolean(
        cart?.items.length &&
        quote.data?.valid &&
        form.fullName &&
        form.email &&
        form.phone &&
        form.recipientName &&
        form.recipientPhone &&
        form.state &&
        form.city &&
        form.line1 &&
        (paymentOption === 'FULL_ONLINE' || pod?.enabled),
      ),
    [cart, quote.data, form, paymentOption, pod],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const result = await createOrder.mutateAsync({
        contact: { fullName: form.fullName, email: form.email, phone: form.phone },
        address: {
          recipientName: form.recipientName,
          phone: form.recipientPhone,
          line1: form.line1,
          city: form.city,
          state: form.state,
          landmark: form.landmark || undefined,
          deliveryInstructions: form.notes || undefined,
        },
        deliveryMethod,
        paymentOption,
        couponCode: appliedCoupon || undefined,
        orderNote: form.notes || undefined,
      });
      if (result.guestAccessToken) {
        sessionStorage.setItem(`order-token:${result.order.orderNumber}`, result.guestAccessToken);
      }
      // Redirect to the hosted checkout (Bachs sandbox or the dev simulator).
      window.location.href = result.checkoutUrl;
    } catch (err) {
      if (err instanceof ApiClientError) {
        // Surface field-level validation failures so the customer knows what to fix.
        const details = Array.isArray(err.details)
          ? (err.details as { path?: string; message?: string }[])
          : [];
        const fields = details
          .map((d) => `${(d.path ?? '').replace(/^body\./, '')}: ${d.message ?? 'invalid'}`)
          .filter(Boolean);
        setError(fields.length ? `Please fix: ${fields.join('; ')}` : err.message);
      } else {
        setError('Checkout failed — please try again');
      }
    }
  }

  if (cartLoading) return <p className="py-24 text-center text-white/60">Loading checkout…</p>;
  if (!cart || cart.items.length === 0) {
    return (
      <div className="py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold">Your cart is empty</h1>
        <Link
          to="/products"
          className="mt-4 inline-block rounded-full bg-brand-gradient px-6 py-3 font-display font-bold"
        >
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8">
      <h1 className="font-display text-3xl font-extrabold">Checkout</h1>
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-6">
          {/* Contact */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-display text-xl font-bold">Your details</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="fullName">
                  Full name
                </label>
                <input
                  id="fullName"
                  className={inputCls}
                  value={form.fullName}
                  onChange={set('fullName')}
                  required
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  className={inputCls}
                  value={form.email}
                  onChange={set('email')}
                  required
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="phone">
                  Phone
                </label>
                <input
                  id="phone"
                  className={inputCls}
                  value={form.phone}
                  onChange={set('phone')}
                  required
                />
              </div>
            </div>
          </section>

          {/* Delivery address */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-display text-xl font-bold">Delivery address</h2>
            {addresses && addresses.length > 0 && (
              <div className="mt-3">
                <label className={labelCls} htmlFor="savedAddress">
                  Use a saved address
                </label>
                <select
                  id="savedAddress"
                  className={inputCls}
                  value={selectedAddressId}
                  onChange={(e) => setSelectedAddressId(e.target.value)}
                >
                  <option value="">— enter a different address —</option>
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label ?? a.recipientName} — {a.line1}, {a.city}, {a.state}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="recipientName">
                  Recipient full name
                </label>
                <input
                  id="recipientName"
                  className={inputCls}
                  value={form.recipientName}
                  onChange={set('recipientName')}
                  required
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="recipientPhone">
                  Recipient phone
                </label>
                <input
                  id="recipientPhone"
                  className={inputCls}
                  value={form.recipientPhone}
                  onChange={set('recipientPhone')}
                  required
                />
              </div>
              <div>
                <label className={labelCls} htmlFor="state">
                  State
                </label>
                <select
                  id="state"
                  className={inputCls}
                  value={form.state}
                  onChange={set('state')}
                  required
                >
                  <option value="">Select state</option>
                  {/* Legacy saved addresses may hold a non-standard value — show it so the customer can correct it. */}
                  {form.state && !NIGERIAN_STATES.includes(form.state as (typeof NIGERIAN_STATES)[number]) && (
                    <option value={form.state}>{form.state} — please re-select</option>
                  )}
                  {NIGERIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s === 'FCT' ? 'Abuja (FCT)' : s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="city">
                  City / area
                </label>
                <input
                  id="city"
                  className={inputCls}
                  value={form.city}
                  onChange={set('city')}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="line1">
                  Street address
                </label>
                <input
                  id="line1"
                  className={inputCls}
                  value={form.line1}
                  onChange={set('line1')}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="landmark">
                  Landmark (optional)
                </label>
                <input
                  id="landmark"
                  className={inputCls}
                  value={form.landmark}
                  onChange={set('landmark')}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls} htmlFor="notes">
                  Delivery instructions / order notes (optional)
                </label>
                <textarea
                  id="notes"
                  rows={3}
                  className={inputCls}
                  value={form.notes}
                  onChange={set('notes')}
                />
              </div>
            </div>
          </section>

          {/* Delivery method */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-display text-xl font-bold">Delivery method</h2>
            <div className="mt-4 flex flex-col gap-3">
              {(['STANDARD', 'EXPRESS', 'STORE_PICKUP'] as DeliveryMethod[]).map((m) => (
                <label
                  key={m}
                  className={`flex cursor-pointer items-center justify-between rounded-xl border p-4 ${
                    deliveryMethod === m
                      ? 'border-brand-aqua-400 bg-brand-aqua-500/10'
                      : 'border-white/10 bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="deliveryMethod"
                      checked={deliveryMethod === m}
                      onChange={() => setDeliveryMethod(m)}
                    />
                    <span>
                      <span className="block font-semibold">{DELIVERY_LABELS[m]}</span>
                      <span className="text-xs text-white/60">
                        {m === 'STANDARD' && 'Estimated 3–7 business days'}
                        {m === 'EXPRESS' && 'Estimated 1–3 business days'}
                        {m === 'STORE_PICKUP' && 'Ready in about 6 hours'}
                      </span>
                    </span>
                  </span>
                  <span className="text-sm font-semibold">
                    {quote.isLoading || deliveryMethod !== m
                      ? m === 'EXPRESS'
                        ? '2× standard fee'
                        : '—'
                      : quote.data
                        ? formatNaira(quote.data.deliveryFee)
                        : '—'}
                  </span>
                </label>
              ))}
              {quote.isError && (
                <p className="text-xs text-brand-neon-pink">
                  We couldn’t price delivery for those details — check the state and try again.
                </p>
              )}
              {quote.data && (
                <p className="text-xs text-white/60">
                  {DELIVERY_LABELS[deliveryMethod]}: {quote.data.deliveryEstimate} ·{' '}
                  {formatNaira(quote.data.deliveryFee)}
                </p>
              )}
            </div>
          </section>

          {/* Payment option */}
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h2 className="font-display text-xl font-bold">Payment</h2>
            <div className="mt-4 flex flex-col gap-3">
              <label
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
                  paymentOption === 'FULL_ONLINE'
                    ? 'border-brand-aqua-400 bg-brand-aqua-500/10'
                    : 'border-white/10 bg-white/5'
                }`}
              >
                <input
                  type="radio"
                  name="paymentOption"
                  className="mt-1"
                  checked={paymentOption === 'FULL_ONLINE'}
                  onChange={() => setPaymentOption('FULL_ONLINE')}
                />
                <span>
                  <span className="block font-semibold">Pay online now</span>
                  <span className="text-xs text-white/60">
                    Full payment of {quote.data ? formatNaira(quote.data.total) : '…'} via Bachs —
                    card, bank transfer or OPay.
                  </span>
                </span>
              </label>
              <label
                className={`flex items-start gap-3 rounded-xl border p-4 ${
                  pod?.enabled ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                } ${paymentOption === 'PAY_ON_DELIVERY' ? 'border-brand-aqua-400 bg-brand-aqua-500/10' : 'border-white/10 bg-white/5'}`}
              >
                <input
                  type="radio"
                  name="paymentOption"
                  className="mt-1"
                  disabled={!pod?.enabled}
                  checked={paymentOption === 'PAY_ON_DELIVERY'}
                  onChange={() => setPaymentOption('PAY_ON_DELIVERY')}
                />
                <span>
                  <span className="block font-semibold">Pay on Delivery</span>
                  {pod?.enabled ? (
                    <span className="text-xs text-white/60">
                      Pay a {pod.commitmentFeePercent}% commitment fee (
                      {formatNaira(pod.commitmentFeeAmount!)}) online now; the remaining{' '}
                      {formatNaira(pod.balanceOnDelivery!)} is paid at delivery.
                    </span>
                  ) : (
                    <span className="text-xs text-white/60">
                      {pod?.disabledReason ?? 'Pay on Delivery is not available'}
                    </span>
                  )}
                </span>
              </label>
            </div>
          </section>
        </div>

        {/* Summary */}
        <aside className="h-fit rounded-2xl border border-white/10 bg-white/5 p-5 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-bold">Order summary</h2>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {cart.items.map((i) => (
              <li key={i.id} className="flex justify-between gap-3">
                <span className="text-white/80">
                  {i.quantity} × {i.productName}{' '}
                  <span className="text-white/50">({i.variantName})</span>
                </span>
                <span>{formatNaira(i.lineTotal)}</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2 border-t border-white/10 pt-3">
            <input
              type="text"
              value={coupon}
              onChange={(e) => setCoupon(e.target.value.toUpperCase())}
              placeholder="Coupon code"
              className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm uppercase placeholder:normal-case placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none"
            />
            {appliedCoupon ? (
              <button
                type="button"
                className="rounded-full border border-white/20 px-4 py-2 text-sm text-white/70 hover:bg-white/10"
                onClick={() => {
                  setAppliedCoupon('');
                  setCoupon('');
                }}
              >
                Remove
              </button>
            ) : (
              <button
                type="button"
                className="rounded-full border border-brand-aqua-400/50 px-4 py-2 text-sm text-brand-aqua-300 disabled:opacity-50"
                disabled={!coupon || quote.isFetching}
                onClick={() => setAppliedCoupon(coupon)}
              >
                Apply
              </button>
            )}
          </div>
          {quote.data?.couponError && (
            <p className="mt-1 text-xs text-brand-neon-pink">{quote.data.couponError}</p>
          )}
          <dl className="mt-4 flex flex-col gap-2 border-t border-white/10 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-white/70">Subtotal</dt>
              <dd>{formatNaira(quote.data?.subtotal ?? cart.subtotal)}</dd>
            </div>
            {Number(quote.data?.discountTotal ?? 0) > 0 && (
              <div className="flex justify-between text-brand-aqua-300">
                <dt>Discount{quote.data!.coupon ? ` (${quote.data!.coupon.code})` : ''}</dt>
                <dd>−{formatNaira(quote.data!.discountTotal)}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-white/70">{DELIVERY_LABELS[deliveryMethod]}</dt>
              <dd>{quote.data ? formatNaira(quote.data.deliveryFee) : '…'}</dd>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{quote.data ? formatNaira(quote.data.total) : '…'}</dd>
            </div>
            {paymentOption === 'PAY_ON_DELIVERY' && pod?.enabled && (
              <>
                <div className="flex justify-between text-brand-aqua-300">
                  <dt>Payable now ({pod.commitmentFeePercent}% commitment)</dt>
                  <dd>{formatNaira(pod.commitmentFeeAmount!)}</dd>
                </div>
                <div className="flex justify-between text-white/70">
                  <dt>Balance at delivery</dt>
                  <dd>{formatNaira(pod.balanceOnDelivery!)}</dd>
                </div>
              </>
            )}
          </dl>
          {error && <p className="mt-3 text-sm text-brand-neon-pink">{error}</p>}
          {quote.data && !quote.data.valid && (
            <p className="mt-3 text-xs text-brand-neon-yellow">
              Some items no longer meet the minimum quantity or stock requirements.
            </p>
          )}
          <button
            type="submit"
            disabled={!canSubmit || createOrder.isPending}
            className="mt-4 w-full rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:cursor-not-allowed disabled:opacity-50"
          >
            {createOrder.isPending
              ? 'Creating your order…'
              : `Pay ${formatNaira(
                  paymentOption === 'PAY_ON_DELIVERY' && pod?.enabled
                    ? pod.commitmentFeeAmount!
                    : (quote.data?.total ?? '0'),
                )} now`}
          </button>
          <p className="mt-3 text-center text-xs text-white/50">
            You’ll complete payment securely on Bachs. Your order is confirmed only after payment is
            verified.
          </p>
        </aside>
      </div>
    </form>
  );
}
