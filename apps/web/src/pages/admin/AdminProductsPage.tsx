import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { useAdminProducts, useAdminMutations } from '@/features/admin/use-admin';

const STATUS_TABS = ['', 'ACTIVE', 'DRAFT', 'ARCHIVED'] as const;

export function AdminProductsPage() {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('search') ?? '');
  const page = Number(params.get('page') ?? '1') || 1;
  const status = params.get('status') ?? '';
  const { data, isLoading } = useAdminProducts({
    page,
    search: params.get('search') ?? undefined,
    status: status || undefined,
  });
  const { archiveProduct, updateProduct } = useAdminMutations();

  const update = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next);
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Products</h1>
        <div className="flex gap-2">
          <Link
            to="/admin/categories"
            className="rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/15"
          >
            Categories
          </Link>
          <Link
            to="/admin/products/new"
            className="rounded-full bg-brand-gradient px-4 py-2 text-sm font-semibold"
          >
            + New product
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ search, page: '' });
          }}
        >
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products"
            aria-label="Search products"
            className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-sm text-white"
          />
        </form>
        <div className="flex gap-1">
          {STATUS_TABS.map((s) => (
            <button
              key={s || 'all'}
              type="button"
              onClick={() => update({ status: s, page: '' })}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${
                status === s ? 'bg-brand-gradient' : 'bg-white/10 hover:bg-white/15'
              }`}
            >
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      {isLoading && <p className="text-white/60">Loading…</p>}
      {data && (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/5 text-left text-xs uppercase text-white/60">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Min qty</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Tiers</th>
                <th className="px-4 py-3">Featured</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => {
                const stock = p.variants.reduce(
                  (sum, v) =>
                    sum +
                    Math.max(
                      0,
                      (v.inventory?.quantityOnHand ?? 0) - (v.inventory?.quantityReserved ?? 0),
                    ),
                  0,
                );
                return (
                  <tr key={p.id} className="border-t border-white/10">
                    <td className="px-4 py-3">
                      <Link
                        to={`/admin/products/${p.id}`}
                        className="font-semibold hover:text-brand-aqua-300"
                      >
                        {p.name}
                      </Link>
                      <p className="text-xs text-white/50">{p.category?.name ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          p.status === 'ACTIVE'
                            ? 'bg-brand-aqua-500/20 text-brand-aqua-300'
                            : p.status === 'DRAFT'
                              ? 'bg-white/15 text-white/70'
                              : 'bg-brand-neon-pink/20 text-brand-neon-pink'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">{formatNaira(p.basePrice)}</td>
                    <td className="px-4 py-3">{p.minOrderQuantity}</td>
                    <td className="px-4 py-3">{stock}</td>
                    <td className="px-4 py-3">{p.priceTiers.length}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          updateProduct.mutate({ id: p.id, data: { isFeatured: !p.isFeatured } })
                        }
                        className={p.isFeatured ? 'text-brand-neon-yellow' : 'text-white/40'}
                        aria-label={p.isFeatured ? `Unfeature ${p.name}` : `Feature ${p.name}`}
                      >
                        ★
                      </button>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2 text-xs">
                        <Link
                          to={`/admin/products/${p.id}`}
                          className="text-brand-aqua-300 hover:underline"
                        >
                          Edit
                        </Link>
                        {p.status !== 'ARCHIVED' ? (
                          <button
                            type="button"
                            onClick={() => archiveProduct.mutate(p.id)}
                            className="text-brand-neon-pink hover:underline"
                          >
                            Archive
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              updateProduct.mutate({ id: p.id, data: { status: 'ACTIVE' } })
                            }
                            className="text-brand-aqua-300 hover:underline"
                          >
                            Activate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data.items.length === 0 && <p className="p-6 text-center text-white/50">No products.</p>}
        </div>
      )}

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => update({ page: String(page - 1) })}
            className="rounded-full bg-white/10 px-4 py-2 disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-white/70">
            Page {page} of {data.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => update({ page: String(page + 1) })}
            className="rounded-full bg-white/10 px-4 py-2 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
