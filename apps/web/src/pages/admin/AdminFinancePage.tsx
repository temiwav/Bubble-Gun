import { useState } from 'react';
import { formatNaira } from '@bubblerush/shared';
import { usePayments, usePayment, useRequestRefund } from '@/features/admin/use-management';
import { Card, Empty, Loading, Pagination, btnPrimary, inputCls } from '@/components/admin/ui';
import { OrderStatusBadge } from '@/components/OrderDetail';

const PURPOSE_LABEL: Record<string, string> = {
  FULL_PAYMENT: 'Full payment',
  COMMITMENT_FEE: 'COD commitment',
  DELIVERY_BALANCE: 'COD balance',
};

function PaymentDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: p, isLoading } = usePayment(id);
  const refund = useRequestRefund();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  if (isLoading || !p) return <Loading />;
  const refundable = (Number(p.amount) - Number(p.amountRefunded)).toFixed(2);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="bg-night-900 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-xl font-bold">{p.reference}</h3>
          <button type="button" className="text-white/50" onClick={onClose}>
            ✕
          </button>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-white/50">Order</dt>
            <dd>{p.order.orderNumber}</dd>
          </div>
          <div>
            <dt className="text-white/50">Customer</dt>
            <dd>{p.order.email}</dd>
          </div>
          <div>
            <dt className="text-white/50">Provider</dt>
            <dd>{p.provider}</dd>
          </div>
          <div>
            <dt className="text-white/50">Purpose</dt>
            <dd>{PURPOSE_LABEL[p.purpose] ?? p.purpose}</dd>
          </div>
          <div>
            <dt className="text-white/50">Status</dt>
            <dd>{p.status}</dd>
          </div>
          <div>
            <dt className="text-white/50">Amount</dt>
            <dd>
              {formatNaira(p.amount)} {p.currency}
            </dd>
          </div>
          <div>
            <dt className="text-white/50">Refunded</dt>
            <dd>{formatNaira(p.amountRefunded)}</dd>
          </div>
          <div>
            <dt className="text-white/50">Paid at</dt>
            <dd>{p.paidAt ? new Date(p.paidAt).toLocaleString() : '—'}</dd>
          </div>
          {p.collectionChannel && (
            <div>
              <dt className="text-white/50">Channel</dt>
              <dd>{p.collectionChannel}</dd>
            </div>
          )}
          {p.collectedBy && (
            <div>
              <dt className="text-white/50">Collected by</dt>
              <dd>{p.collectedBy.email}</dd>
            </div>
          )}
          {p.failureReason && (
            <div className="col-span-2">
              <dt className="text-white/50">Failure</dt>
              <dd className="text-rose-300">{p.failureReason}</dd>
            </div>
          )}
        </dl>

        <h4 className="mt-5 text-sm font-semibold uppercase text-white/50">Refunds</h4>
        {p.refunds.length === 0 ? (
          <p className="text-sm text-white/50">None.</p>
        ) : (
          <ul className="text-sm">
            {p.refunds.map((r: { id: string; amount: string; status: string }) => (
              <li key={r.id} className="border-t border-white/5 py-1">
                {formatNaira(r.amount)} — {r.status}
              </li>
            ))}
          </ul>
        )}

        {p.status === 'SUCCEEDED' && Number(refundable) > 0 && (
          <div className="mt-4 rounded-xl border border-white/10 p-3">
            <p className="mb-2 text-xs text-white/60">
              Request refund (refundable: {formatNaira(refundable)})
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                className={`${inputCls} w-32`}
                placeholder="Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <input
                className={`${inputCls} flex-1`}
                placeholder="Reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <button
                type="button"
                className={btnPrimary}
                disabled={!amount || !reason || refund.isPending}
                onClick={() => refund.mutate({ paymentId: p.id, amount, reason })}
              >
                Request refund
              </button>
            </div>
            {refund.isError && (
              <p className="mt-2 text-xs text-rose-300">{(refund.error as Error).message}</p>
            )}
            {refund.isSuccess && (
              <p className="mt-2 text-xs text-brand-aqua-300">
                Refund request submitted for review.
              </p>
            )}
          </div>
        )}

        <h4 className="mt-5 text-sm font-semibold uppercase text-white/50">Webhook events</h4>
        {p.events.length === 0 ? (
          <p className="text-sm text-white/50">None.</p>
        ) : (
          <ul className="text-xs text-white/60">
            {p.events.map(
              (e: {
                providerEventId: string;
                type: string;
                signatureValid: boolean;
                processingError: string | null;
                receivedAt: string;
              }) => (
                <li key={e.providerEventId} className="border-t border-white/5 py-1">
                  {e.type} · {new Date(e.receivedAt).toLocaleString()} · sig{' '}
                  {e.signatureValid ? '✓' : '✗'}
                  {e.processingError && (
                    <span className="text-rose-300"> · {e.processingError}</span>
                  )}
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

export function AdminFinancePage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [purpose, setPurpose] = useState('');
  const [search, setSearch] = useState('');
  const { data, isLoading } = usePayments({
    page,
    status: status || undefined,
    purpose: purpose || undefined,
    search: search || undefined,
  });
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Finance</h1>
      <div className="flex flex-wrap gap-3">
        <input
          className={`${inputCls} min-w-56`}
          placeholder="Reference, order or email"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          className={inputCls}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="PENDING">Pending</option>
          <option value="SUCCEEDED">Succeeded</option>
          <option value="FAILED">Failed</option>
        </select>
        <select
          className={inputCls}
          value={purpose}
          onChange={(e) => {
            setPurpose(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All purposes</option>
          <option value="FULL_PAYMENT">Full payment</option>
          <option value="COMMITMENT_FEE">COD commitment</option>
          <option value="DELIVERY_BALANCE">COD balance</option>
        </select>
      </div>
      <Card>
        {isLoading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Empty text="No transactions." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase text-white/50">
                <tr>
                  <th className="px-3 py-2">Reference</th>
                  <th>Order</th>
                  <th>Purpose</th>
                  <th>Amount</th>
                  <th>Refunded</th>
                  <th>Status</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((p) => (
                  <tr key={p.id} className="border-t border-white/5">
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        className="font-mono text-brand-aqua-300 hover:underline"
                        onClick={() => setSelected(p.id)}
                      >
                        {p.reference}
                      </button>
                    </td>
                    <td className="font-mono">{p.order.orderNumber}</td>
                    <td>{PURPOSE_LABEL[p.purpose] ?? p.purpose}</td>
                    <td>{formatNaira(p.amount)}</td>
                    <td>{formatNaira(p.amountRefunded)}</td>
                    <td>
                      <OrderStatusBadge status={p.status} />
                    </td>
                    <td className="text-xs text-white/50">
                      {new Date(p.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onPage={setPage} />
      </Card>
      {selected && <PaymentDetail id={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
