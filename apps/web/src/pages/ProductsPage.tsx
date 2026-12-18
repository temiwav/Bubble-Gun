import { Catalogue } from '@/components/Catalogue';
import { usePageMeta } from '@/lib/use-page-meta';

export function ProductsPage() {
  usePageMeta('Products', 'Browse wholesale bubble guns, machines and party supplies.');
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">All products</h1>
      <Catalogue />
    </div>
  );
}
