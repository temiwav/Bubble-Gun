import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { QuantityInput } from '@/components/QuantityInput';
import { useRemoveCartItem, useUpdateCartItem } from '@/features/cart/use-cart';
import type { CartItem } from '@/lib/types';

/**
 * One cart line. Quantity updates are serialized per row: rapid ± clicks or a
 * typed commit always resolve against the latest requested quantity, never a
 * stale intermediate response.
 */
export function CartItemRow({ item }: { item: CartItem }) {
  const updateItem = useUpdateCartItem();
  const removeItem = useRemoveCartItem();
  const desired = useRef<number | null>(null);
  const inflight = useRef(false);

  const commit = (quantity: number) => {
    desired.current = quantity;
    if (inflight.current) return;
    const next = desired.current;
    inflight.current = true;
    updateItem.mutate(
      { itemId: item.id, quantity: next },
      {
        onSettled: () => {
          inflight.current = false;
          if (desired.current !== null && desired.current !== next) {
            commit(desired.current);
          }
        },
      },
    );
  };

  return (
    <li className="flex flex-wrap gap-4 rounded-2xl border border-white/10 bg-white/5 p-4 sm:flex-nowrap">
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
      <div className="flex flex-col items-end justify-between gap-2">
        <p className="font-bold">{formatNaira(item.lineTotal)}</p>
        <div className="flex items-center gap-3">
          <QuantityInput
            compact
            value={item.quantity}
            onCommit={commit}
            max={item.stockAvailable > 0 ? item.stockAvailable : undefined}
            label={`Quantity for ${item.productName}`}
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
  );
}
