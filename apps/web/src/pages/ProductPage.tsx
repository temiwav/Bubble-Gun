import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { QuantityInput } from '@/components/QuantityInput';
import { useProduct } from '@/features/catalogue/use-catalogue';
import { useAddToCart } from '@/features/cart/use-cart';
import { useToggleWishlist } from '@/features/wishlist/use-wishlist';
import { usePageMeta } from '@/lib/use-page-meta';

export function ProductPage() {
  const { slug } = useParams<{ slug: string }>();
  const { data: product, isLoading, isError } = useProduct(slug);
  usePageMeta(product?.name, product?.description ?? undefined);
  const [variantId, setVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  const addToCart = useAddToCart();
  const toggleWishlist = useToggleWishlist();

  const variant = useMemo(
    () =>
      product?.variants.find((v) => v.id === variantId) ??
      product?.variants.find((v) => v.isDefault) ??
      product?.variants[0],
    [product, variantId],
  );

  const images = useMemo(() => {
    if (!product) return [];
    const merged = [...(variant?.images ?? []), ...product.images];
    const seen = new Set<string>();
    return merged.filter((img) => (seen.has(img.id) ? false : (seen.add(img.id), true)));
  }, [product, variant]);

  if (isLoading) return <p className="py-24 text-center text-white/60">Loading…</p>;
  if (isError || !product)
    return <p className="py-24 text-center text-brand-neon-pink">Product not found.</p>;

  const unitPrice = variant?.priceOverride ?? product.basePrice;
  const inStock = (variant?.stockAvailable ?? 0) > 0;
  const belowMin = quantity < product.minOrderQuantity;
  // Same rule as the pricing service: the highest tier at or below the
  // quantity applies. Displayed as an estimate — the backend stays authoritative.
  const activeTier =
    [...product.priceTiers]
      .sort((a, b) => a.minQuantity - b.minQuantity)
      .filter((t) => t.minQuantity > 0 && t.minQuantity <= quantity)
      .at(-1) ?? null;
  const effectiveUnitPrice = activeTier?.unitPrice ?? unitPrice;
  const lineEstimate = Number(effectiveUnitPrice) * quantity;
  const nextTier = product.priceTiers.find((t) => t.minQuantity > 0 && t.minQuantity > quantity);
  const activeImage = images[Math.min(imageIndex, images.length - 1)];
  const jsonLd = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description ?? product.name,
    image: activeImage ? [new URL(activeImage.url, window.location.origin).href] : undefined,
    offers: {
      '@type': 'Offer',
      priceCurrency: 'NGN',
      price: unitPrice,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  });

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <script type="application/ld+json">{jsonLd}</script>
      <div className="flex flex-col gap-3">
        <div className="aspect-[4/3] overflow-hidden rounded-2xl border border-white/10 bg-white/5">
          {activeImage ? (
            <img
              src={activeImage.url}
              alt={activeImage.altText ?? product.name}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-white/40">No image</div>
          )}
        </div>
        {images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto">
            {images.map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setImageIndex(i)}
                aria-label={`View image ${i + 1}`}
                className={`h-20 w-24 shrink-0 overflow-hidden rounded-lg border-2 ${
                  i === imageIndex ? 'border-brand-aqua-400' : 'border-transparent'
                }`}
              >
                <img src={img.url} alt={img.altText ?? ''} className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-5">
        <div>
          <p className="text-sm uppercase tracking-wide text-brand-aqua-300">
            {product.category?.name}
          </p>
          <h1 className="mt-1 font-display text-3xl font-extrabold sm:text-4xl">{product.name}</h1>
        </div>

        <div className="flex items-baseline gap-3">
          <span className="text-3xl font-extrabold">{formatNaira(unitPrice)}</span>
          {product.compareAtPrice && Number(product.compareAtPrice) > Number(unitPrice) && (
            <span className="text-lg text-white/50 line-through">
              {formatNaira(product.compareAtPrice)}
            </span>
          )}
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              inStock
                ? 'bg-brand-aqua-500/20 text-brand-aqua-300'
                : 'bg-brand-neon-pink/20 text-brand-neon-pink'
            }`}
          >
            {inStock ? `${variant?.stockAvailable} in stock` : 'Out of stock'}
          </span>
        </div>

        {product.description && <p className="text-white/75">{product.description}</p>}

        {product.variants.length > 1 && (
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-semibold text-white/80">Variant</legend>
            <div className="flex flex-wrap gap-2">
              {product.variants.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVariantId(v.id);
                    setImageIndex(0);
                  }}
                  className={`rounded-full px-4 py-2 text-sm font-medium ${
                    variant?.id === v.id
                      ? 'bg-brand-gradient text-white'
                      : 'bg-white/10 text-white/70 hover:bg-white/15'
                  }`}
                >
                  {v.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {product.priceTiers.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <h2 className="mb-2 text-sm font-semibold text-white/80">Wholesale pricing</h2>
            <table className="w-full text-sm">
              <tbody>
                <tr className="text-white/70">
                  <td className="py-1">1+</td>
                  <td className="py-1 text-right">{formatNaira(unitPrice)} / unit</td>
                </tr>
                {product.priceTiers.map((t) => (
                  <tr
                    key={t.minQuantity}
                    className={
                      quantity >= t.minQuantity
                        ? 'font-semibold text-brand-aqua-300'
                        : 'text-white/70'
                    }
                  >
                    <td className="py-1">{t.label ?? `${t.minQuantity}+`}</td>
                    <td className="py-1 text-right">{formatNaira(t.unitPrice)} / unit</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {nextTier && (
              <p className="mt-2 text-xs text-brand-neon-yellow">
                Add {nextTier.minQuantity - quantity} more to unlock{' '}
                {formatNaira(nextTier.unitPrice)} per unit
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-white/5 p-4">
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm text-white/80">Quantity</span>
              <QuantityInput
                value={quantity}
                onCommit={setQuantity}
                max={inStock ? variant?.stockAvailable : 0}
                disabled={!inStock || !variant}
                label={`Quantity for ${product.name}`}
              />
            </div>
            <div className="flex flex-col pb-1">
              <span className="text-xs text-white/60">
                {quantity} × {formatNaira(effectiveUnitPrice)}
                {activeTier ? ' (tier price)' : ''}
              </span>
              <span className="text-xl font-extrabold">{formatNaira(lineEstimate)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!inStock || !variant || addToCart.isPending}
              onClick={() => addToCart.mutate({ variantId: variant!.id, quantity })}
              className="rounded-full bg-brand-gradient px-6 py-3 font-display font-bold shadow-glow-purple disabled:opacity-50"
            >
              {addToCart.isPending ? 'Adding…' : 'Add to cart'}
            </button>
            <button
              type="button"
              onClick={() => toggleWishlist.mutate(product)}
              className="rounded-full border border-white/20 px-5 py-3 text-sm hover:bg-white/10"
            >
              ♡ Wishlist
            </button>
          </div>
        </div>

        {belowMin && (
          <p className="text-sm text-brand-neon-yellow">
            Minimum order quantity for this product is {product.minOrderQuantity} unit
            {product.minOrderQuantity > 1 ? 's' : ''} (across all variants).
          </p>
        )}
        {addToCart.isSuccess && (
          <p className="text-sm text-brand-aqua-300">
            Added to cart!{' '}
            <Link to="/cart" className="font-semibold underline hover:text-brand-aqua-200">
              View cart
            </Link>
          </p>
        )}
        {addToCart.isError && (
          <p className="text-sm text-brand-neon-pink">
            {addToCart.error?.message ?? 'Could not add to cart.'}
          </p>
        )}
      </div>
    </div>
  );
}
