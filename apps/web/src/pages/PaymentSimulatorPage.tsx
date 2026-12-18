import { useSearchParams, useNavigate } from 'react-router-dom';
import { useSimulatePayment } from '@/features/checkout/use-checkout';
import { ApiClientError } from '@/lib/api-client';
import { useState } from 'react';
import { usePageMeta } from '@/lib/use-page-meta';

/**
 * Development-only page that stands in for the hosted Bachs checkout. It calls
 * the API's dev simulate endpoint, which runs the same code path as a verified
 * webhook. This page is meaningless when PAYMENT_PROVIDER=bachs.
 */
export function PaymentSimulatorPage() {
  usePageMeta('Payment simulator', undefined, true);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const reference = params.get('reference');
  const simulate = useSimulatePayment();
  const [error, setError] = useState<string | null>(null);

  async function run(outcome: 'succeeded' | 'failed') {
    if (!reference) return;
    setError(null);
    try {
      await simulate.mutateAsync({ reference, outcome });
      const orderNumber = reference.split('-').slice(0, 3).join('-');
      navigate(`/payment/result?order=${orderNumber}&reference=${reference}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Simulation failed');
    }
  }

  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <h1 className="font-display text-3xl font-extrabold">Payment simulator</h1>
      <p className="mt-3 text-sm text-white/60">
        Development stand-in for the hosted Bachs checkout. Reference:{' '}
        <code className="text-brand-aqua-300">{reference}</code>
      </p>
      <div className="mt-6 flex justify-center gap-3">
        <button
          type="button"
          disabled={simulate.isPending}
          onClick={() => run('succeeded')}
          className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold disabled:opacity-50"
        >
          Simulate success
        </button>
        <button
          type="button"
          disabled={simulate.isPending}
          onClick={() => run('failed')}
          className="rounded-full border border-white/20 px-6 py-3 font-display font-bold text-white/80 disabled:opacity-50"
        >
          Simulate failure
        </button>
      </div>
      {error && <p className="mt-4 text-sm text-brand-neon-pink">{error}</p>}
    </div>
  );
}
