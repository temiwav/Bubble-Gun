import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { CartItemRow } from '@/components/CartItemRow';
import { useCart } from '@/features/cart/use-cart';
import { useMe } from '@/features/auth/use-auth';
import { usePageMeta } from '@/lib/use-page-meta';

export function CartPage() {
  usePageMeta('Cart', undefined, true);
  const { data: cart, isLoading } = useCart();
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
            <CartItemRow key={item.id} item={item} />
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
          <Link
            to="/products"
            className="mt-3 block text-center text-sm text-brand-aqua-300 hover:underline"
          >
            Continue shopping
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
