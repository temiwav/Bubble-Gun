import { describe, expect, it } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';
import { meetsMinimumOrderQuantity, resolveUnitPrice } from './pricing.service.js';

const product = {
  basePrice: new Decimal('100.00'),
  minOrderQuantity: 5,
  priceTiers: [
    { minQuantity: 10, unitPrice: '90.00' },
    { minQuantity: 25, unitPrice: '80.00' },
  ],
};

describe('resolveUnitPrice', () => {
  it('returns base price below the first tier', () => {
    const r = resolveUnitPrice(product, null, 5);
    expect(r.unitPrice.toFixed(2)).toBe('100.00');
    expect(r.appliedTier).toBeNull();
    expect(r.nextTier).toMatchObject({ minQuantity: 10, quantityNeeded: 5 });
  });

  it('applies the highest qualifying tier', () => {
    expect(resolveUnitPrice(product, null, 10).unitPrice.toFixed(2)).toBe('90.00');
    expect(resolveUnitPrice(product, null, 24).unitPrice.toFixed(2)).toBe('90.00');
    expect(resolveUnitPrice(product, null, 25).unitPrice.toFixed(2)).toBe('80.00');
    expect(resolveUnitPrice(product, null, 100).unitPrice.toFixed(2)).toBe('80.00');
  });

  it('reports no next tier at the top tier', () => {
    expect(resolveUnitPrice(product, null, 100).nextTier).toBeNull();
  });

  it('prefers variant priceOverride over base price when no tier qualifies', () => {
    const r = resolveUnitPrice(product, { priceOverride: '120.00' }, 5);
    expect(r.unitPrice.toFixed(2)).toBe('120.00');
  });

  it('tier price overrides variant priceOverride', () => {
    const r = resolveUnitPrice(product, { priceOverride: '120.00' }, 30);
    expect(r.unitPrice.toFixed(2)).toBe('80.00');
  });

  it('works with unsorted tier input', () => {
    const messy = {
      ...product,
      priceTiers: [
        { minQuantity: 25, unitPrice: '80.00' },
        { minQuantity: 10, unitPrice: '90.00' },
      ],
    };
    expect(resolveUnitPrice(messy, null, 12).unitPrice.toFixed(2)).toBe('90.00');
    expect(resolveUnitPrice(messy, null, 12).nextTier).toMatchObject({ minQuantity: 25 });
  });
});

describe('meetsMinimumOrderQuantity', () => {
  it('is evaluated against the combined product quantity', () => {
    expect(meetsMinimumOrderQuantity(product, 4)).toBe(false);
    expect(meetsMinimumOrderQuantity(product, 5)).toBe(true);
    expect(meetsMinimumOrderQuantity(product, 500)).toBe(true);
  });
});
