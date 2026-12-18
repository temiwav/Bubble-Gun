import { Fragment, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api-client';
import {
  useInventory,
  useAdjustInventory,
  type InventoryRow,
} from '@/features/admin/use-management';
import {
  Card,
  Empty,
  Loading,
  Pagination,
  btnGhost,
  btnPrimary,
  inputCls,
} from '@/components/admin/ui';

const REASONS = ['RESTOCK', 'DAMAGED', 'LOST', 'COUNT_CORRECTION', 'RETURNED', 'OTHER'];

function AdjustForm({ row, onDone }: { row: InventoryRow; onDone: () => void }) {
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('RESTOCK');
  const [note, setNote] = useState('');
  const adjust = useAdjustInventory();
  return (
    <div className="bg-night-900/60 mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-white/10 p-3">
      <label className="text-xs text-white/60">
        Adjustment (±units)
        <input
          className={`${inputCls} mt-1 w-28`}
          type="number"
          value={delta}
          onChange={(e) => setDelta(e.target.value)}
        />
      </label>
      <label className="text-xs text-white/60">
        Reason
        <select
          className={`${inputCls} mt-1`}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        >
          {REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label className="min-w-40 flex-1 text-xs text-white/60">
        Note (optional)
        <input
          className={`${inputCls} mt-1 w-full`}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <button
        type="button"
        className={btnPrimary}
        disabled={!delta || Number(delta) === 0 || adjust.isPending}
        onClick={() =>
          adjust.mutate(
            { variantId: row.variantId, delta: Number(delta), reason, note: note || undefined },
            { onSuccess: onDone },
          )
        }
      >
        {adjust.isPending ? 'Saving…' : 'Record'}
      </button>
      <button type="button" className={btnGhost} onClick={onDone}>
        Cancel
      </button>
      {adjust.isError && (
        <p className="w-full text-xs text-rose-300">{String((adjust.error as Error).message)}</p>
      )}
    </div>
  );
}

export function AdminInventoryPage() {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const { data, isLoading } = useInventory({ page, filter, search: search || undefined });
  const [showMovements, setShowMovements] = useState<InventoryRow | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Inventory</h1>
      <div className="flex flex-wrap gap-3">
        <input
          className={`${inputCls} min-w-56`}
          placeholder="Search SKU or product"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        <select
          className={inputCls}
          value={filter}
          onChange={(e) => {
            setFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="all">All stock</option>
          <option value="low">Low stock</option>
          <option value="out">Out of stock</option>
        </select>
      </div>
      <Card>
        {isLoading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Empty text="No inventory matches." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase text-white/50">
                <tr>
                  <th className="px-3 py-2">Product / SKU</th>
                  <th>On hand</th>
                  <th>Reserved</th>
                  <th>Available</th>
                  <th>Threshold</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <Fragment key={r.variantId}>
                    <tr className="border-t border-white/5">
                      <td className="px-3 py-2">
                        <p className="font-medium">{r.productName}</p>
                        <p className="text-xs text-white/50">
                          {r.variantName} · {r.sku}
                        </p>
                      </td>
                      <td className="text-center">{r.quantityOnHand}</td>
                      <td className="text-center">{r.quantityReserved}</td>
                      <td className="text-center">{r.available}</td>
                      <td className="text-center">{r.lowStockThreshold ?? 10}</td>
                      <td>
                        {r.isOut ? (
                          <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-xs text-rose-300">
                            Out
                          </span>
                        ) : r.isLow ? (
                          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">
                            Low
                          </span>
                        ) : (
                          <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-xs text-emerald-300">
                            OK
                          </span>
                        )}
                      </td>
                      <td className="space-x-2 text-right">
                        <button
                          type="button"
                          className="text-xs text-brand-aqua-300 hover:underline"
                          onClick={() => setEditing(editing === r.variantId ? null : r.variantId)}
                        >
                          Adjust
                        </button>
                        <button
                          type="button"
                          className="text-xs text-white/50 hover:underline"
                          onClick={() =>
                            setShowMovements(showMovements?.variantId === r.variantId ? null : r)
                          }
                        >
                          History
                        </button>
                      </td>
                    </tr>
                    {editing === r.variantId && (
                      <tr>
                        <td colSpan={7}>
                          <AdjustForm row={r} onDone={() => setEditing(null)} />
                        </td>
                      </tr>
                    )}
                    {showMovements?.variantId === r.variantId && (
                      <tr>
                        <td colSpan={7}>
                          <MovementList variantId={r.variantId} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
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

function MovementList({ variantId }: { variantId: string }) {
  const { data } = useQuery({
    queryKey: ['admin', 'movements', variantId],
    queryFn: () =>
      apiGet<{
        items: {
          id: string;
          delta: number;
          onHandBefore: number;
          onHandAfter: number;
          reason: string;
          note: string | null;
          createdAt: string;
          actor: { firstName: string; lastName: string; email: string } | null;
        }[];
      }>(`/admin/inventory/${variantId}/movements?pageSize=20`),
  });
  if (!data || data.items.length === 0)
    return <p className="py-2 text-xs text-white/50">No adjustments recorded.</p>;
  return (
    <table className="w-full text-xs">
      <thead className="text-left uppercase text-white/40">
        <tr>
          <th className="py-1">When</th>
          <th>Δ</th>
          <th>Before → After</th>
          <th>Reason</th>
          <th>Note</th>
          <th>By</th>
        </tr>
      </thead>
      <tbody>
        {data.items.map((m) => (
          <tr key={m.id} className="border-t border-white/5">
            <td className="py-1">{new Date(m.createdAt).toLocaleString()}</td>
            <td className={m.delta >= 0 ? 'text-emerald-300' : 'text-rose-300'}>
              {m.delta > 0 ? `+${m.delta}` : m.delta}
            </td>
            <td>
              {m.onHandBefore} → {m.onHandAfter}
            </td>
            <td>{m.reason}</td>
            <td className="text-white/50">{m.note ?? '—'}</td>
            <td className="text-white/50">
              {m.actor ? `${m.actor.firstName} ${m.actor.lastName}` : '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
