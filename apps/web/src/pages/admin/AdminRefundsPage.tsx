import { useState } from 'react';
import { formatNaira } from '@bubblerush/shared';
import { useRefunds, useReviewRefund } from '@/features/admin/use-management';
import {
  Card,
  Empty,
  Loading,
  Pagination,
  btnDanger,
  btnPrimary,
  inputCls,
} from '@/components/admin/ui';

export function AdminRefundsPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const { data, isLoading } = useRefunds({ page, status: status || undefined });
  const review = useReviewRefund();
  const [note, setNote] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Refunds</h1>
      <select
        className={`${inputCls} w-52`}
        value={status}
        onChange={(e) => {
          setStatus(e.target.value);
          setPage(1);
        }}
      >
        <option value="">All</option>
        <option value="REQUESTED">Requested</option>
        <option value="PROCESSING">Processing</option>
        <option value="SUCCEEDED">Succeeded</option>
        <option value="FAILED">Failed</option>
        <option value="REJECTED">Rejected</option>
      </select>
      {error && (
        <p className="rounded-lg bg-rose-500/15 px-4 py-2 text-sm text-rose-300">{error}</p>
      )}
      <Card>
        {isLoading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Empty text="No refund requests." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase text-white/50">
                <tr>
                  <th className="px-3 py-2">Refund</th>
                  <th>Order / payment</th>
                  <th>Amount</th>
                  <th>Reason</th>
                  <th>Requested by</th>
                  <th>Status</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="border-t border-white/5 align-top">
                    <td className="px-3 py-2 font-mono">
                      {r.reference}
                      <p className="text-xs text-white/40">
                        {new Date(r.createdAt).toLocaleDateString()}
                      </p>
                    </td>
                    <td>
                      {r.order.orderNumber}
                      <p className="text-xs text-white/40">{r.payment.reference}</p>
                    </td>
                    <td>{formatNaira(r.amount)}</td>
                    <td className="max-w-48">{r.reason ?? '—'}</td>
                    <td className="text-xs text-white/60">{r.requestedBy?.email ?? '—'}</td>
                    <td>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${r.status === 'SUCCEEDED' ? 'bg-emerald-500/15 text-emerald-300' : r.status === 'REJECTED' || r.status === 'FAILED' ? 'bg-rose-500/15 text-rose-300' : 'bg-amber-500/15 text-amber-300'}`}
                      >
                        {r.status}
                      </span>
                      {r.reviewedBy && (
                        <p className="mt-1 text-xs text-white/40">by {r.reviewedBy.email}</p>
                      )}
                    </td>
                    <td>
                      {(r.status === 'REQUESTED' || r.status === 'PROCESSING') && (
                        <div className="flex flex-col gap-1">
                          <input
                            className={`${inputCls} w-40`}
                            placeholder="Note"
                            value={note[r.id] ?? ''}
                            onChange={(e) => setNote({ ...note, [r.id]: e.target.value })}
                          />
                          <div className="flex gap-1">
                            <button
                              type="button"
                              className={btnPrimary}
                              disabled={review.isPending}
                              onClick={() =>
                                review.mutate(
                                  { id: r.id, decision: 'APPROVE', note: note[r.id] },
                                  { onError: (e) => setError((e as Error).message) },
                                )
                              }
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className={btnDanger}
                              disabled={review.isPending}
                              onClick={() =>
                                review.mutate(
                                  { id: r.id, decision: 'REJECT', note: note[r.id] },
                                  { onError: (e) => setError((e as Error).message) },
                                )
                              }
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onPage={setPage} />
      </Card>
    </div>
  );
}
