import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { apiGet } from '@/lib/api-client';
import type { ProductDetail } from '@/lib/types';
import { useRemoveFromWishlist, useWishlist } from '@/features/wishlist/use-wishlist';
import { useAddToCart } from '@/features/cart/use-cart';
import { useMe } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

export function WishlistPage() {
  usePageMeta('Wishlist', undefined, true);
  const { data: items, isLoading } = useWishlist();
  const { data: me } = useMe();
  const addToCart = useAddToCart();
  const remove = useRemoveFromWishlist();

  const moveToCart = async (slug: string) => {
    const product = await apiGet<ProductDetail>(`/catalogue/products/${slug}`);
    const variant = product.variants.find((v) => v.isDefault) ?? product.variants[0];
    if (!variant) return;
    addToCart.mutate({ variantId: variant.id, quantity: product.minOrderQuantity });
  };

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading wishlist…</p>;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Wishlist</h1>
      {!me && (
        <p className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-white/70">
          This is a temporary guest wishlist.{' '}
          <Link to="/login" className="text-brand-aqua-300 hover:underline">
            Sign in
          </Link>{' '}
          to save it to your account.
        </p>
      )}
      {!items || items.length === 0 ? (
        <p className="py-16 text-center text-white/60">
          Nothing saved yet.{' '}
          <Link to="/products" className="text-brand-aqua-300 hover:underline">
            Browse products
          </Link>
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex flex-col rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              <Link to={`/products/${item.slug}`} className="flex items-center gap-4">
                <div className="h-20 w-24 shrink-0 overflow-hidden rounded-lg bg-white/5">
                  {item.imageUrl && (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  )}
                </div>
                <div>
                  <p className="font-display font-bold">{item.name}</p>
                  <p className="text-sm text-white/70">from {formatNaira(item.lowestTierPrice)}</p>
                </div>
              </Link>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void moveToCart(item.slug)}
                  className="flex-1 rounded-full bg-brand-gradient px-4 py-2 text-sm font-semibold"
                >
                  Move to cart
                </button>
                <button
                  type="button"
                  onClick={() => remove.mutate(item.id)}
                  className="rounded-full border border-white/20 px-4 py-2 text-sm text-white/70 hover:bg-white/10"
                >
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
