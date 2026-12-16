import { Decimal } from '@prisma/client/runtime/library';

export interface PriceTier {
  minQuantity: number;
  unitPrice: Decimal | number | string;
}

export interface PricedProduct {
  basePrice: Decimal | number | string;
  minOrderQuantity: number;
  priceTiers: PriceTier[];
}

export interface PricedVariant {
  priceOverride?: Decimal | number | string | null;
}

export interface ResolvedPrice {
  /** Unit price after applying the highest qualifying tier. Decimal. */
  unitPrice: Decimal;
  /** The tier applied, if any. */
  appliedTier: PriceTier | null;
  /** The next tier the customer could unlock, or null when at the top tier. */
  nextTier: { minQuantity: number; unitPrice: Decimal; quantityNeeded: number } | null;
  /** The quantity evaluated (all variants of the product combined). */
  evaluatedQuantity: number;
}

function toDecimal(value: Decimal | number | string): Decimal {
  return value instanceof Decimal ? value : new Decimal(value);
}

/**
 * Resolves the unit price for a product at a given aggregate quantity.
 *
 * Business rules:
 * - `quantity` is the combined quantity across ALL variants of the product.
 * - The tier with the highest minQuantity that is <= quantity applies, and its
 *   price replaces the variant/product price outright (absolute tier pricing).
 * - Without a qualifying tier, the variant's priceOverride (if any) or the
 *   product basePrice applies.
 */
export function resolveUnitPrice(
  product: PricedProduct,
  variant: PricedVariant | null,
  quantity: number,
): ResolvedPrice {
  const tiers = [...product.priceTiers].sort((a, b) => a.minQuantity - b.minQuantity);
  const appliedTier = tiers.filter((t) => t.minQuantity <= quantity).at(-1) ?? null;
  const nextTierRaw = tiers.find((t) => t.minQuantity > quantity) ?? null;

  const fallback = variant?.priceOverride ?? product.basePrice;
  const unitPrice = appliedTier ? toDecimal(appliedTier.unitPrice) : toDecimal(fallback);

  return {
    unitPrice,
    appliedTier,
    nextTier: nextTierRaw
      ? {
          minQuantity: nextTierRaw.minQuantity,
          unitPrice: toDecimal(nextTierRaw.unitPrice),
          quantityNeeded: nextTierRaw.minQuantity - quantity,
        }
      : null,
    evaluatedQuantity: quantity,
  };
}

/** True when the combined product quantity meets the product's minimum order quantity. */
export function meetsMinimumOrderQuantity(
  product: PricedProduct,
  combinedQuantity: number,
): boolean {
  return combinedQuantity >= product.minOrderQuantity;
}
