import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTrackOrder } from '@/features/orders/use-orders';
import { OrderStatusBadge, OrderSummaryCard, OrderTimeline } from '@/components/OrderDetail';
import { ApiClientError } from '@/lib/api-client';
import { usePageMeta } from '@/lib/use-page-meta';

/** Guest order tracking — needs the order number plus the access token issued at checkout. */
export function TrackOrderPage() {
  usePageMeta('Track your order', 'Check the status of a BubbleRush order.');
  const [params] = useSearchParams();
  const [orderNumber, setOrderNumber] = useState(params.get('orderNumber') ?? '');
  const [token, setToken] = useState(params.get('token') ?? '');
  const [submitted, setSubmitted] = useState<{ orderNumber: string; token: string } | null>(null);

  // Guests arriving from checkout get the token from sessionStorage.
  useEffect(() => {
    const num = params.get('orderNumber');
    if (num && !token) {
      const saved = sessionStorage.getItem(`order-token:${num}`);
      if (saved) setToken(saved);
    }
  }, [params, token]);

  const query = useTrackOrder(submitted?.orderNumber ?? null, submitted?.token ?? null);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitted({ orderNumber: orderNumber.trim(), token: token.trim() });
  }

  const order = query.data;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-extrabold">Track your order</h1>
      {!order && (
        <form
          onSubmit={onSubmit}
          className="mt-6 flex flex-col gap-4 rounded-2xl border border-white/10 bg-white/5 p-5"
        >
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-white/60">
              Order number
            </label>
            <input
              className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="BR-2026-000001"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase text-white/60">
              Access token
            </label>
            <input
              className="w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="The tracking token shown after checkout"
              required
            />
          </div>
          {query.isError && (
            <p className="text-sm text-brand-neon-pink">
              {query.error instanceof ApiClientError
                ? query.error.message
                : 'Could not find that order'}
            </p>
          )}
          <button
            type="submit"
            className="w-fit rounded-full bg-brand-gradient px-6 py-2.5 font-display font-bold"
          >
            Track order
          </button>
        </form>
      )}

      {order && (
        <div className="mt-6 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-mono text-xl font-bold text-brand-aqua-300">{order.orderNumber}</h2>
            <div className="flex gap-2">
              <OrderStatusBadge status={order.status} />
              <OrderStatusBadge status={order.paymentStatus} />
            </div>
          </div>
          <OrderSummaryCard order={order} />
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h3 className="font-display font-bold">Tracking</h3>
            <div className="mt-4">
              <OrderTimeline order={order} />
            </div>
          </section>
          <button
            type="button"
            onClick={() => {
              setSubmitted(null);
            }}
            className="w-fit text-sm text-brand-aqua-300 underline"
          >
            Track another order
          </button>
        </div>
      )}
    </div>
  );
}
