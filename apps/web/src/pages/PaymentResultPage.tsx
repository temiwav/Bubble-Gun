import { Link, useSearchParams } from 'react-router-dom';
import { usePaymentStatus } from '@/features/checkout/use-checkout';
import { useMe } from '@/features/auth/use-auth';
import type { PaymentStatusView } from '@/lib/types';
import { usePageMeta } from '@/lib/use-page-meta';

/**
 * Payment landing page. A browser redirect is NEVER treated as proof of
 * payment — this page polls the server, which only reports SUCCEEDED after a
 * verified Bachs webhook has run.
 */
export function PaymentResultPage() {
  usePageMeta('Payment', undefined, true);
  const [params] = useSearchParams();
  const orderNumber = params.get('order');
  const cancelled = params.get('cancelled') === '1';

  // Find the payment reference from the order's payments (auth) or the query param (guest/simulator).
  const reference = params.get('reference');
  const status = usePaymentStatus(reference);

  const cancelledBanner = cancelled && (
    <p className="mt-4 rounded-xl border border-brand-neon-yellow/40 bg-brand-neon-yellow/10 p-3 text-sm text-brand-neon-yellow">
      You left the payment page before finishing. If you were charged, the order will confirm
      automatically once Bachs notifies us.
    </p>
  );

  return (
    <div className="mx-auto max-w-lg py-24 text-center">
      <h1 className="font-display text-3xl font-extrabold">Payment status</h1>
      <p className="mt-2 text-white/60">
        Order <span className="font-mono text-brand-aqua-300">{orderNumber}</span>
      </p>
      {cancelledBanner}
      {!reference ? (
        <p className="mt-6 text-sm text-white/60">
          <Link className="text-brand-aqua-300 underline" to={`/orders/${orderNumber}`}>
            Open your order
          </Link>{' '}
          to see its verified payment status, or{' '}
          <Link className="text-brand-aqua-300 underline" to="/track-order">
            track it as a guest
          </Link>
          .
        </p>
      ) : (
        <StatusBody status={status.data} isLoading={status.isLoading} orderNumber={orderNumber} />
      )}
    </div>
  );
}

/** Confirmed-payment panel — authed customers go to their order page, guests to tracking. */
function SuccessBody({ orderNumber }: { orderNumber: string | null }) {
  const { data: me } = useMe();
  const to = orderNumber ? (me ? `/orders/${orderNumber}` : `/track-order?orderNumber=${orderNumber}`) : '/orders';
  return (
    <div className="mt-6 rounded-2xl border border-brand-aqua-400/40 bg-brand-aqua-500/10 p-6">
      <p className="font-display text-xl font-bold">Payment confirmed</p>
      <p className="mt-2 text-sm text-white/70">Your order {orderNumber} is confirmed.</p>
      <Link
        to={to}
        className="mt-4 inline-block rounded-full bg-brand-gradient px-6 py-2 font-display font-bold"
      >
        View order
      </Link>
    </div>
  );
}

function StatusBody({
  status,
  isLoading,
  orderNumber,
}: {
  status: PaymentStatusView | undefined;
  isLoading: boolean;
  orderNumber: string | null;
}) {
  if (isLoading || !status || status.status === 'PENDING') {
    return (
      <div className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-6">
        <p className="font-display text-xl font-bold">Awaiting verification…</p>
        <p className="mt-2 text-sm text-white/60">
          We’re waiting for Bachs to confirm your payment. This page updates automatically — do not
          pay again.
        </p>
      </div>
    );
  }
  if (status.status === 'SUCCEEDED') {
    return <SuccessBody orderNumber={status.order.orderNumber ?? orderNumber} />;
  }
  return (
    <div className="mt-6 rounded-2xl border border-brand-neon-pink/40 bg-brand-neon-pink/10 p-6">
      <p className="font-display text-xl font-bold">Payment {status.status.toLowerCase()}</p>
      <p className="mt-2 text-sm text-white/70">
        Your payment could not be confirmed. Any reserved stock has been released — please start a
        new checkout.
      </p>
      <Link
        to="/products"
        className="mt-4 inline-block rounded-full bg-brand-gradient px-6 py-2 font-display font-bold"
      >
        Back to the shop
      </Link>
    </div>
  );
}
