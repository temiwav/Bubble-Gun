import { Link, useParams } from 'react-router-dom';
import { useOrder } from '@/features/orders/use-orders';
import { OrderStatusBadge, OrderSummaryCard, OrderTimeline } from '@/components/OrderDetail';
import { usePageMeta } from '@/lib/use-page-meta';

export function OrderDetailPage() {
  usePageMeta('Order', undefined, true);
  const { orderNumber } = useParams();
  const { data: order, isLoading, isError } = useOrder(orderNumber!);

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading order…</p>;
  if (isError || !order) {
    return (
      <div className="py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold">Order not found</h1>
        <Link to="/orders" className="mt-4 inline-block text-brand-aqua-300 underline">
          Back to my orders
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-extrabold">{order.orderNumber}</h1>
          <p className="text-sm text-white/50">
            Placed {new Date(order.placedAt).toLocaleString()}
          </p>
        </div>
        <div className="flex gap-2">
          <OrderStatusBadge status={order.status} />
          <OrderStatusBadge status={order.paymentStatus} />
        </div>
      </div>

      {order.status === 'PENDING_PAYMENT' && order.payments[0]?.checkoutUrl && (
        <p className="rounded-xl border border-brand-neon-yellow/40 bg-brand-neon-yellow/10 p-3 text-sm text-brand-neon-yellow">
          This order is awaiting payment verification.{' '}
          <a href={order.payments[0].checkoutUrl} className="underline">
            Return to payment
          </a>
        </p>
      )}

      <OrderSummaryCard order={order} />

      <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <h3 className="font-display font-bold">Tracking</h3>
        <div className="mt-4">
          <OrderTimeline order={order} />
        </div>
      </section>
    </div>
  );
}
