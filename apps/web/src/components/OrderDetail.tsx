import { formatNaira } from '@bubblerush/shared';
import type { OrderView } from '@/lib/types';

const STATUS_STEPS = [
  'CONFIRMED',
  'PROCESSING',
  'PACKED',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

function statusLabel(status: string) {
  return status
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function OrderStatusBadge({ status }: { status: string }) {
  const colour =
    status === 'DELIVERED' || status === 'PAID' || status === 'SUCCEEDED'
      ? 'text-brand-aqua-300 border-brand-aqua-400/40 bg-brand-aqua-500/10'
      : status === 'CANCELLED' || status === 'FAILED'
        ? 'text-brand-neon-pink border-brand-neon-pink/40 bg-brand-neon-pink/10'
        : 'text-brand-neon-yellow border-brand-neon-yellow/40 bg-brand-neon-yellow/10';
  return (
    <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${colour}`}>
      {statusLabel(status)}
    </span>
  );
}

export function OrderTimeline({ order }: { order: OrderView }) {
  const done = new Set(order.statusHistory.map((h) => h.status));
  const cancelled = order.status === 'CANCELLED' || order.status === 'FAILED';
  return (
    <ol className="relative flex flex-col gap-4 border-l border-white/15 pl-5">
      {order.statusHistory.map((h) => (
        <li key={h.id} className="relative">
          <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-brand-aqua-400" />
          <p className="text-sm font-semibold">{statusLabel(h.status)}</p>
          <p className="text-xs text-white/50">
            {new Date(h.createdAt).toLocaleString()}
            {h.actor && ` · ${h.actor.firstName} ${h.actor.lastName}`}
          </p>
          {h.note && <p className="text-xs text-white/60">{h.note}</p>}
        </li>
      ))}
      {!cancelled &&
        STATUS_STEPS.filter((s) => !done.has(s)).map((s) => (
          <li key={s} className="relative opacity-40">
            <span className="absolute -left-[27px] top-1 h-3 w-3 rounded-full bg-white/20" />
            <p className="text-sm font-semibold">{statusLabel(s)}</p>
          </li>
        ))}
    </ol>
  );
}

export function OrderSummaryCard({ order }: { order: OrderView }) {
  const a = order.shippingAddress;
  const isPickup = order.deliveryMethod === 'STORE_PICKUP';
  const collected =
    order.payments
      ?.filter((p) => p.purpose === 'DELIVERY_BALANCE' && p.status === 'SUCCEEDED')
      .reduce((sum, p) => sum + Number(p.amount), 0) ?? 0;
  const outstanding = Math.max(0, Number(order.amountDueOnDelivery) - collected);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <h3 className="font-display font-bold">Items</h3>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {order.items.map((i) => (
            <li key={i.id} className="flex justify-between gap-3">
              <span>
                {i.quantity} × {i.productName}
                <span className="text-white/50"> ({i.variantName})</span>
              </span>
              <span>{formatNaira(i.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-4 flex flex-col gap-1 border-t border-white/10 pt-3 text-sm">
          <div className="flex justify-between">
            <dt className="text-white/60">Subtotal</dt>
            <dd>{formatNaira(order.subtotal)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-white/60">Delivery</dt>
            <dd>{formatNaira(order.deliveryFee)}</dd>
          </div>
          <div className="flex justify-between font-bold">
            <dt>Total</dt>
            <dd>{formatNaira(order.total)}</dd>
          </div>
          {order.paymentOption === 'PAY_ON_DELIVERY' && (
            <>
              <div className="flex justify-between text-brand-aqua-300">
                <dt>Commitment paid online</dt>
                <dd>{order.commitmentFeeAmount ? formatNaira(order.commitmentFeeAmount) : '—'}</dd>
              </div>
              <div className="flex justify-between text-white/70">
                <dt>Outstanding at delivery</dt>
                <dd>{formatNaira(outstanding.toFixed(2))}</dd>
              </div>
            </>
          )}
        </dl>
      </section>
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <h3 className="font-display font-bold">{isPickup ? 'Store pickup' : 'Delivery'}</h3>
        <p className="mt-3 text-sm text-white/70">
          {a.recipientName}
          <br />
          {a.phone}
          <br />
          {isPickup ? (
            <>Collect at our store — {order.deliveryEstimate ?? 'about 6 hours'}.</>
          ) : (
            <>
              {a.line1}
              {a.line2 ? `, ${a.line2}` : ''}
              <br />
              {a.city}, {a.state}
              {a.landmark ? ` — near ${a.landmark}` : ''}
            </>
          )}
        </p>
        {order.deliveryEstimate && !isPickup && (
          <p className="mt-2 text-xs text-white/50">Estimated: {order.deliveryEstimate}</p>
        )}
        {order.customerNote && (
          <p className="mt-2 text-xs text-white/50">Note: {order.customerNote}</p>
        )}
        <h3 className="mt-5 font-display font-bold">Payments</h3>
        {(() => {
          const pending = order.payments.find((p) => p.status === 'PENDING' && p.checkoutUrl);
          return pending?.checkoutUrl ? (
            <a
              href={pending.checkoutUrl}
              className="mt-3 inline-block rounded-full bg-brand-gradient px-6 py-2 font-display font-bold"
            >
              Complete payment
            </a>
          ) : null;
        })()}
        <ul className="mt-2 flex flex-col gap-2 text-sm">
          {order.payments.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3">
              <span className="text-white/70">
                {p.purpose === 'FULL_PAYMENT'
                  ? 'Online payment'
                  : p.purpose === 'COMMITMENT_FEE'
                    ? 'Commitment fee'
                    : `Balance (${p.collectionChannel?.toLowerCase() ?? 'offline'})`}
              </span>
              <span className="flex items-center gap-2">
                {formatNaira(p.amount)}
                <OrderStatusBadge status={p.status} />
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
