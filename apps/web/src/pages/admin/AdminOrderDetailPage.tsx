import { useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import {
  useAddOrderNote,
  useAdminOrder,
  useCollectDeliveryBalance,
  useUpdateOrderStatus,
} from '@/features/orders/use-orders';
import { OrderStatusBadge, OrderSummaryCard, OrderTimeline } from '@/components/OrderDetail';
import { ApiClientError } from '@/lib/api-client';

const NEXT_STATUSES: Record<string, string[]> = {
  CONFIRMED: ['PROCESSING', 'CANCELLED'],
  PROCESSING: ['PACKED', 'CANCELLED'],
  PACKED: ['DISPATCHED', 'READY_FOR_PICKUP', 'CANCELLED'],
  DISPATCHED: ['OUT_FOR_DELIVERY'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED'],
  READY_FOR_PICKUP: ['DELIVERED', 'FAILED'],
};

const inputCls = 'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white';

export function AdminOrderDetailPage() {
  const { id } = useParams();
  const { data: order, isLoading } = useAdminOrder(id!);
  const updateStatus = useUpdateOrderStatus(id!);
  const collect = useCollectDeliveryBalance(id!);
  const addNote = useAddOrderNote(id!);
  const [note, setNote] = useState('');
  const [balance, setBalance] = useState({ amount: '', channel: 'CASH' });
  const [error, setError] = useState<string | null>(null);

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading order…</p>;
  if (!order) return <p className="py-24 text-center text-white/60">Order not found.</p>;

  const transitions = NEXT_STATUSES[order.status] ?? [];
  const outstanding =
    Number(order.amountDueOnDelivery) -
    (order.payments
      ?.filter((p) => p.purpose === 'DELIVERY_BALANCE' && p.status === 'SUCCEEDED')
      .reduce((s, p) => s + Number(p.amount), 0) ?? 0);
  const canCollect =
    order.paymentOption === 'PAY_ON_DELIVERY' &&
    order.paymentStatus === 'COMMITMENT_PAID' &&
    outstanding > 0;

  async function submitNote(e: FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    await addNote.mutateAsync(note.trim());
    setNote('');
  }

  async function submitBalance(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await collect.mutateAsync(balance);
      setBalance({ amount: '', channel: 'CASH' });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Failed to record the collection');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link to="/admin/orders" className="text-xs text-brand-aqua-300 underline">
            ← all orders
          </Link>
          <h1 className="font-display text-3xl font-extrabold">{order.orderNumber}</h1>
          <p className="text-sm text-white/50">
            {order.email} {order.phone ? `· ${order.phone}` : ''} · placed{' '}
            {new Date(order.placedAt).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-2">
          <OrderStatusBadge status={order.status} />
          <OrderStatusBadge status={order.paymentStatus} />
        </div>
      </div>

      {/* Status transitions */}
      {transitions.length > 0 && (
        <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-display font-bold">Update status</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {transitions.map((s) => (
              <button
                key={s}
                type="button"
                disabled={updateStatus.isPending}
                onClick={() =>
                  updateStatus.mutate({ status: s }, { onError: (e) => setError(e.message) })
                }
                className={`rounded-full px-5 py-2 font-display text-sm font-bold ${
                  s === 'CANCELLED' || s === 'FAILED'
                    ? 'border border-brand-neon-pink/50 text-brand-neon-pink'
                    : 'bg-brand-gradient'
                } disabled:opacity-50`}
              >
                {s.replaceAll('_', ' ')}
              </button>
            ))}
          </div>
        </section>
      )}

      <OrderSummaryCard order={order} />

      {/* COD balance collection */}
      {canCollect && (
        <form
          onSubmit={submitBalance}
          className="rounded-2xl border border-white/10 bg-white/5 p-5"
        >
          <h3 className="font-display font-bold">Record delivery balance</h3>
          <p className="mt-1 text-sm text-white/60">
            Outstanding:{' '}
            <span className="font-semibold text-brand-neon-yellow">
              {formatNaira(outstanding.toFixed(2))}
            </span>
          </p>
          <div className="mt-3 flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs uppercase text-white/50">Amount (₦)</label>
              <input
                className={`${inputCls} w-40`}
                value={balance.amount}
                onChange={(e) => setBalance((b) => ({ ...b, amount: e.target.value }))}
                placeholder={outstanding.toFixed(2)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase text-white/50">Channel</label>
              <select
                className={inputCls}
                value={balance.channel}
                onChange={(e) => setBalance((b) => ({ ...b, channel: e.target.value }))}
              >
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="POS">POS</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={collect.isPending}
              className="rounded-full bg-brand-gradient px-5 py-2 font-display font-bold disabled:opacity-50"
            >
              Record payment
            </button>
          </div>
        </form>
      )}
      {error && <p className="text-sm text-brand-neon-pink">{error}</p>}

      {/* Timeline + notes */}
      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-display font-bold">Status history</h3>
          <div className="mt-4">
            <OrderTimeline order={order} />
          </div>
        </section>
        <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h3 className="font-display font-bold">Internal notes</h3>
          <ul className="mt-3 flex flex-col gap-2 text-sm">
            {order.notes?.length ? (
              order.notes.map((n) => (
                <li key={n.id} className="rounded-lg bg-white/5 p-3">
                  <p>{n.body}</p>
                  <p className="mt-1 text-xs text-white/40">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </li>
              ))
            ) : (
              <li className="text-white/50">No notes yet.</li>
            )}
          </ul>
          <form onSubmit={submitNote} className="mt-4 flex gap-2">
            <input
              className={inputCls}
              placeholder="Add an internal note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
            <button
              type="submit"
              className="rounded-full bg-brand-gradient px-4 py-2 font-display font-bold"
            >
              Add
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
