import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { useOrders } from '@/features/orders/use-orders';
import { OrderStatusBadge } from '@/components/OrderDetail';
import { usePageMeta } from '@/lib/use-page-meta';

export function OrdersPage() {
  usePageMeta('My orders', undefined, true);
  const [page, setPage] = useState(1);
  const { data, isLoading } = useOrders(page);

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading your orders…</p>;

  if (!data || data.items.length === 0) {
    return (
      <div className="py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold">No orders yet</h1>
        <Link
          to="/products"
          className="mt-4 inline-block rounded-full bg-brand-gradient px-6 py-3 font-display font-bold"
        >
          Start shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">My orders</h1>
      <ul className="flex flex-col gap-3">
        {data.items.map((o) => (
          <li key={o.id}>
            <Link
              to={`/orders/${o.orderNumber}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 hover:border-brand-aqua-400/50"
            >
              <div>
                <p className="font-mono font-semibold text-brand-aqua-300">{o.orderNumber}</p>
                <p className="text-xs text-white/50">
                  {new Date(o.placedAt).toLocaleDateString()} · {o.itemCount} items
                </p>
              </div>
              <div className="flex items-center gap-3">
                {Number(o.amountDueOnDelivery) > 0 && (
                  <span className="text-xs text-white/60">
                    {formatNaira(o.amountDueOnDelivery)} due at delivery
                  </span>
                )}
                <span className="font-semibold">{formatNaira(o.total)}</span>
                <OrderStatusBadge status={o.status} />
                <OrderStatusBadge status={o.paymentStatus} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {data.totalPages > 1 && (
        <nav className="flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-full border border-white/15 px-4 py-1.5 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-white/60">
            Page {data.page} of {data.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-full border border-white/15 px-4 py-1.5 disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
