import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { useCart, useRemoveCartItem, useUpdateCartItem } from '@/features/cart/use-cart';
import { useMe } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

export function CartPage() {
  usePageMeta('Cart', undefined, true);
  const { data: cart, isLoading } = useCart();
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();
  const { data: me } = useMe();

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading cart…</p>;

  if (!cart || cart.items.length === 0) {
    return (
      <div className="py-24 text-center">
        <h1 className="font-display text-3xl font-extrabold">Your cart is empty</h1>
        <Link
          to="/products"
          className="mt-4 inline-block rounded-full bg-brand-gradient px-6 py-3 font-display font-bold"
        >
          Browse products
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-display text-3xl font-extrabold">Your cart</h1>

      <div className="grid gap-8 lg:grid-cols-[1fr_320px]">
        <ul className="flex flex-col gap-4">
          {cart.items.map((item) => (
            <li
              key={item.id}
              className="flex gap-4 rounded-2xl border border-white/10 bg-white/5 p-4"
            >
              <div className="h-24 w-28 shrink-0 overflow-hidden rounded-lg bg-white/5">
                {item.imageUrl && (
                  <img
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-full w-full object-cover"
                  />
                )}
              </div>
              <div className="flex flex-1 flex-col gap-1">
                <Link
                  to={`/products/${item.productSlug}`}
                  className="font-display font-bold hover:text-brand-aqua-200"
                >
                  {item.productName}
                </Link>
                <p className="text-xs text-white/60">
                  {item.variantName} · SKU {item.sku}
                </p>
                <p className="text-sm">
                  {formatNaira(item.unitPrice)} / unit
                  {item.appliedTierMinQuantity && (
                    <span className="ml-2 rounded-full bg-brand-aqua-500/20 px-2 py-0.5 text-xs text-brand-aqua-300">
                      {item.appliedTierMinQuantity}+ tier applied
                    </span>
                  )}
                </p>
                {item.nextTier && (
                  <p className="text-xs text-brand-neon-yellow">
                    Add {item.nextTier.quantityNeeded} more of this product to unlock{' '}
                    {formatNaira(item.nextTier.unitPrice)} / unit
                  </p>
                )}
                {!item.meetsMinimumQuantity && (
                  <p className="text-xs text-brand-neon-pink">
                    Minimum order is {item.minOrderQuantity} units for this product (you have{' '}
                    {item.combinedProductQuantity}).
                  </p>
                )}
                {!item.inStock && (
                  <p className="text-xs text-brand-neon-pink">
                    Only {item.stockAvailable} in stock.
                  </p>
                )}
              </div>
              <div className="flex flex-col items-end justify-between">
                <p className="font-bold">{formatNaira(item.lineTotal)}</p>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    aria-label={`Quantity for ${item.productName}`}
                    value={item.quantity}
                    onChange={(e) =>
                      updateItem.mutate({
                        itemId: item.id,
                        quantity: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-16 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-sm text-white"
                  />
                  <button
                    type="button"
                    onClick={() => removeItem.mutate(item.id)}
                    className="text-xs text-white/60 hover:text-brand-neon-pink"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>

        <aside className="h-fit rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="font-display text-xl font-bold">Summary</h2>
          <dl className="mt-3 flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-white/70">Subtotal ({cart.itemCount} items)</dt>
              <dd>{formatNaira(cart.subtotal)}</dd>
            </div>
            <div className="flex justify-between border-t border-white/10 pt-2 text-base font-bold">
              <dt>Total</dt>
              <dd>{formatNaira(cart.total)}</dd>
            </div>
          </dl>
          {!cart.valid && (
            <p className="mt-3 text-xs text-brand-neon-yellow">
              Some items need attention before checkout.
            </p>
          )}
          <Link
            to="/checkout"
            className={`mt-4 block w-full rounded-full px-6 py-3 text-center font-display font-bold ${
              cart.valid
                ? 'bg-brand-gradient'
                : 'pointer-events-none cursor-not-allowed bg-white/10 text-white/50'
            }`}
          >
            Checkout
          </Link>
          {!me && (
            <p className="mt-3 text-xs text-white/60">
              <Link to="/login" className="text-brand-aqua-300 hover:underline">
                Sign in
              </Link>{' '}
              to save your cart to your account.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
