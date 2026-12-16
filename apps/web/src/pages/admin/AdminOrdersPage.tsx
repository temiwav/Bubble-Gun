import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatNaira, ORDER_STATUSES, ORDER_PAYMENT_STATUSES } from '@bubblerush/shared';
import { useAdminOrders } from '@/features/orders/use-orders';
import { OrderStatusBadge } from '@/components/OrderDetail';

export function AdminOrdersPage() {
  const [status, setStatus] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const { data, isLoading } = useAdminOrders({ status, paymentStatus, search, page });

  const selectCls = 'rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white';

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Orders</h1>
      <div className="flex flex-wrap gap-3">
        <input
          className={`${selectCls} min-w-56`}
          placeholder="Search order number or email"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          className={selectCls}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
        <select
          className={selectCls}
          value={paymentStatus}
          onChange={(e) => {
            setPaymentStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All payment states</option>
          {ORDER_PAYMENT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replaceAll('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-white/60">Loading orders…</p>
      ) : !data || data.items.length === 0 ? (
        <p className="py-12 text-center text-white/60">No orders match.</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-white/5 text-left text-xs uppercase text-white/50">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Placed</th>
                <th className="px-4 py-3">Items</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Payment</th>
                <th className="px-4 py-3">COD balance</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.id} className="border-t border-white/10 hover:bg-white/5">
                  <td className="px-4 py-3">
                    <Link
                      to={`/admin/orders/${o.orderNumber}`}
                      className="font-mono font-semibold text-brand-aqua-300 hover:underline"
                    >
                      {o.orderNumber}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-white/70">
                    {new Date(o.placedAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">{o.itemCount}</td>
                  <td className="px-4 py-3 font-semibold">{formatNaira(o.total)}</td>
                  <td className="px-4 py-3">
                    <OrderStatusBadge status={o.status} />
                  </td>
                  <td className="px-4 py-3">
                    <OrderStatusBadge status={o.paymentStatus} />
                  </td>
                  <td className="px-4 py-3 text-white/70">
                    {Number(o.amountDueOnDelivery) > 0 ? formatNaira(o.amountDueOnDelivery) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && data.totalPages > 1 && (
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
