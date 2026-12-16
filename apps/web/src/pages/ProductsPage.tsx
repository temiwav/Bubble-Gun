import { Catalogue } from '@/components/Catalogue';

export function ProductsPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">All products</h1>
      <Catalogue />
    </div>
  );
}
