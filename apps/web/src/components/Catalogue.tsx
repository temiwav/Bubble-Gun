import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { ProductSort } from '@bubblerush/shared';
import { ProductCard } from '@/components/ProductCard';
import { useCategories, useProducts } from '@/features/catalogue/use-catalogue';

const PAGE_SIZE = 12;

const SORT_OPTIONS: { value: ProductSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'featured', label: 'Featured' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name_asc', label: 'Name A–Z' },
];

export function Catalogue() {
  const [params, setParams] = useSearchParams();
  const [searchInput, setSearchInput] = useState(params.get('search') ?? '');
  const page = Number(params.get('page') ?? '1') || 1;
  const query = useMemo(
    () => ({
      search: params.get('search') ?? undefined,
      category: params.get('category') ?? undefined,
      sort: (params.get('sort') as ProductSort | null) ?? 'newest',
      featured: params.get('featured') === 'true' ? true : undefined,
      page,
      pageSize: PAGE_SIZE,
    }),
    [params, page],
  );

  const { data: categories } = useCategories();
  const { data, isLoading, isError } = useProducts(query);

  const update = (patch: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value === '') next.delete(key);
      else next.set(key, value);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { preventScrollReset: true });
  };

  return (
    <section aria-label="Product catalogue" className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <form
          role="search"
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault();
            update({ search: searchInput.trim() || undefined });
          }}
        >
          <label htmlFor="catalogue-search" className="sr-only">
            Search products
          </label>
          <input
            id="catalogue-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search bubble guns, machines, party packs…"
            className="w-full rounded-full border border-white/15 bg-white/5 px-5 py-2.5 text-sm text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none"
          />
          <button
            type="submit"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-brand-gradient px-4 py-1.5 text-sm font-semibold"
          >
            Search
          </button>
        </form>
        <label className="flex items-center gap-2 text-sm text-white/70">
          Sort
          <select
            value={query.sort}
            onChange={(e) => update({ sort: e.target.value })}
            className="rounded-full border border-white/15 bg-brand-ink px-3 py-2 text-sm text-white"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-2" role="list" aria-label="Categories">
        <button
          type="button"
          onClick={() => update({ category: undefined })}
          className={`rounded-full px-4 py-1.5 text-sm font-medium ${
            !query.category
              ? 'bg-brand-gradient text-white'
              : 'bg-white/10 text-white/70 hover:bg-white/15'
          }`}
        >
          All
        </button>
        {categories?.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => update({ category: c.slug })}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${
              query.category === c.slug
                ? 'bg-brand-gradient text-white'
                : 'bg-white/10 text-white/70 hover:bg-white/15'
            }`}
          >
            {c.name} ({c.productCount})
          </button>
        ))}
      </div>

      {isLoading && <p className="py-16 text-center text-white/60">Loading products…</p>}
      {isError && (
        <p className="py-16 text-center text-brand-neon-pink">
          Could not load products. Is the API running?
        </p>
      )}
      {data && data.items.length === 0 && (
        <p className="py-16 text-center text-white/60">No products match your filters.</p>
      )}

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {data?.items.map((product) => (
          <ProductCard key={product.id} product={product} />
        ))}
      </div>

      {data && data.totalPages > 1 && (
        <nav aria-label="Pagination" className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => update({ page: String(page - 1) })}
            className="rounded-full bg-white/10 px-4 py-2 text-sm disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-white/70">
            Page {data.page} of {data.totalPages} · {data.total} products
          </span>
          <button
            type="button"
            disabled={page >= data.totalPages}
            onClick={() => update({ page: String(page + 1) })}
            className="rounded-full bg-white/10 px-4 py-2 text-sm disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}
    </section>
  );
}
