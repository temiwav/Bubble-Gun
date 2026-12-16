import { Link } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import type { ProductSummary } from '@/lib/types';
import { useToggleWishlist } from '@/features/wishlist/use-wishlist';

const BADGE_STYLES: Record<string, string> = {
  FEATURED: 'bg-brand-neon-yellow/90 text-brand-ink',
  NEW: 'bg-brand-aqua-400/90 text-brand-ink',
  SALE: 'bg-brand-neon-pink/90 text-white',
  OUT_OF_STOCK: 'bg-white/20 text-white/80',
};

export function ProductCard({ product }: { product: ProductSummary }) {
  const toggle = useToggleWishlist();
  const image = product.images[0];
  const onSale =
    product.compareAtPrice && Number(product.compareAtPrice) > Number(product.basePrice);

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-white/10 bg-white/5 transition-shadow hover:shadow-glow-purple">
      <Link
        to={`/products/${product.slug}`}
        className="relative block aspect-[4/3] overflow-hidden bg-white/5"
      >
        {image ? (
          <img
            src={image.url}
            alt={image.altText ?? product.name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-white/40">
            No image
          </div>
        )}
        <div className="absolute left-2 top-2 flex flex-col gap-1">
          {product.badges.map((badge) => (
            <span
              key={badge}
              className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${BADGE_STYLES[badge] ?? 'bg-white/20'}`}
            >
              {badge === 'OUT_OF_STOCK'
                ? 'Out of stock'
                : badge.charAt(0) + badge.slice(1).toLowerCase()}
            </span>
          ))}
        </div>
      </Link>
      <button
        type="button"
        aria-label={`${product.name} wishlist toggle`}
        onClick={() => toggle.mutate(product)}
        className="absolute right-2 top-2 rounded-full bg-brand-ink/60 px-2.5 py-1.5 text-sm backdrop-blur transition-colors hover:bg-brand-ink"
      >
        ♡
      </button>
      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-xs uppercase tracking-wide text-brand-aqua-300">
          {product.category?.name ?? 'Uncategorised'}
        </p>
        <Link
          to={`/products/${product.slug}`}
          className="font-display text-lg font-bold leading-snug hover:text-brand-aqua-200"
        >
          {product.name}
        </Link>
        <div className="mt-auto flex items-baseline gap-2">
          <span className="text-lg font-extrabold text-white">
            {formatNaira(product.lowestTierPrice)}
          </span>
          {onSale && (
            <span className="text-sm text-white/50 line-through">
              {formatNaira(product.compareAtPrice!)}
            </span>
          )}
        </div>
        <p className="text-xs text-white/60">
          {product.lowestTierPrice !== product.basePrice
            ? `as low as — from ${formatNaira(product.basePrice)}`
            : `Min. order ${product.minOrderQuantity} pc${product.minOrderQuantity > 1 ? 's' : ''}`}
        </p>
      </div>
    </article>
  );
}
