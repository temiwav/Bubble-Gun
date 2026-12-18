import { Link } from 'react-router-dom';
import { BRAND } from '@bubblerush/shared';
import { Catalogue } from '@/components/Catalogue';
import { ProductCard } from '@/components/ProductCard';
import { useProducts } from '@/features/catalogue/use-catalogue';
import { usePageMeta } from '@/lib/use-page-meta';

export function HomePage() {
  usePageMeta('Home', 'Wholesale bubble guns, machines & party supplies across Nigeria.');
  const { data: featured } = useProducts({
    featured: true,
    sort: 'featured',
    page: 1,
    pageSize: 4,
  });

  return (
    <div className="flex flex-col gap-14">
      <section className="flex flex-col items-start gap-5 pt-6">
        <p className="rounded-full bg-brand-purple-500/20 px-4 py-1 text-sm font-medium text-brand-purple-200 ring-1 ring-brand-purple-400/40">
          Bubble guns · Bubble blasters · Bubble machines · Party packs
        </p>
        <h1 className="max-w-3xl font-display text-4xl font-extrabold leading-tight sm:text-6xl">
          <span className="bg-gradient-to-r from-brand-aqua-300 via-brand-blue-300 to-brand-purple-300 bg-clip-text text-transparent">
            {BRAND.tagline}
          </span>
        </h1>
        <p className="max-w-xl text-lg text-white/75">
          Stock up on bubble fun for parties, events and retail shelves. Bulk pricing for vendors,
          easy ordering for everyone — no wholesale account needed.
        </p>
        <Link
          to="/products"
          className="rounded-full bg-brand-gradient px-6 py-3 font-display text-lg font-bold shadow-glow-purple transition-opacity hover:opacity-90"
        >
          Shop the catalogue
        </Link>
      </section>

      {featured && featured.items.length > 0 && (
        <section aria-label="Featured products" className="flex flex-col gap-4">
          <h2 className="font-display text-2xl font-bold">Featured</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {featured.items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-4">
        <h2 className="font-display text-2xl font-bold">All products</h2>
        <Catalogue />
      </section>
    </div>
  );
}
