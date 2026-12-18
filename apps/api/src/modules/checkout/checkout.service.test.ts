import { describe, expect, it } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';
import type { PrismaClient } from '@prisma/client';
import { createCheckoutService } from './checkout.service.js';
import { createMockProvider } from '../../payments/provider.js';

const settings = {
  standardDeliveryFee: new Decimal('2500'),
  pickupFee: new Decimal('0'),
  standardDeliveryEstimate: '3–7 business days',
  expressDeliveryEstimate: '1–3 business days',
  pickupEstimate: 'About 6 hours',
  payOnDeliveryEnabled: true,
  podCommitmentFeePercent: new Decimal('20'),
  fullOnlinePaymentEnabled: true,
};

function cartWith(items: unknown[]) {
  return {
    cart: { findUnique: async () => ({ id: 'cart1', items }) },
    storeSettings: { upsert: async () => settings },
  } as unknown as PrismaClient;
}

function item(quantity: number, stock = 100) {
  return {
    variantId: 'v1',
    quantity,
    variant: {
      id: 'v1',
      productId: 'p1',
      name: 'Red',
      sku: 'SKU-1',
      priceOverride: null,
      isActive: true,
      inventory: { quantityOnHand: stock, quantityReserved: 0 },
      product: {
        id: 'p1',
        name: 'Bubble Gun',
        status: 'ACTIVE',
        basePrice: new Decimal('1000.00'),
        minOrderQuantity: 5,
        priceTiers: [
          { minQuantity: 10, unitPrice: new Decimal('900.00') },
          { minQuantity: 20, unitPrice: new Decimal('800.00') },
        ],
      },
    },
  };
}

const deps = {
  provider: createMockProvider('http://localhost:5173'),
  webBaseUrl: 'http://localhost:5173',
  checkoutTtlMinutes: 30,
  guestOrderTokenDays: 30,
};

describe('checkout quote', () => {
  it('applies the standard delivery fee from settings', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD' });
    expect(q.subtotal).toBe('5000.00');
    expect(q.deliveryFee).toBe('2500.00');
    expect(q.total).toBe('7500.00');
    expect(q.deliveryEstimate).toBe('3–7 business days');
  });

  it('charges express at twice the standard fee', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'EXPRESS' });
    expect(q.deliveryFee).toBe('5000.00');
    expect(q.total).toBe('10000.00');
  });

  it('uses the configured pickup fee and estimate', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STORE_PICKUP' });
    expect(q.deliveryFee).toBe('0.00');
    expect(q.deliveryEstimate).toBe('About 6 hours');
  });

  it('resolves wholesale tiers server-side', async () => {
    const svc = createCheckoutService({ db: cartWith([item(12)]), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD' });
    expect(q.items[0]!.unitPrice).toBe('900.00');
    expect(q.subtotal).toBe('10800.00');
  });

  it('computes the COD commitment fee and balance', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD' });
    // total 7500 → 20% = 1500
    expect(q.paymentOptions.payOnDelivery.enabled).toBe(true);
    expect(q.paymentOptions.payOnDelivery.commitmentFeeAmount).toBe('1500.00');
    expect(q.paymentOptions.payOnDelivery.balanceOnDelivery).toBe('6000.00');
  });

  it('disables COD below the provider minimum instead of inflating the fee', async () => {
    // total 750 → 20% = 150 — just above minimum; make a cheaper cart.
    const cheapDb = {
      cart: {
        findUnique: async () => ({
          id: 'cart1',
          items: [
            {
              ...item(5),
              variant: {
                ...item(5).variant,
                product: { ...item(5).variant.product, basePrice: new Decimal('10.00') },
              },
            },
          ],
        }),
      },
      storeSettings: { upsert: async () => settings },
    } as unknown as PrismaClient;
    const svc = createCheckoutService({ db: cheapDb, ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STORE_PICKUP' });
    // total 50 → 20% = 10 < ₦100 minimum → COD disabled
    expect(q.paymentOptions.payOnDelivery.enabled).toBe(false);
    expect(q.paymentOptions.payOnDelivery.disabledReason).toContain('₦100');
  });

  it('marks the cart invalid when minimum quantity is unmet', async () => {
    const svc = createCheckoutService({ db: cartWith([item(2)]), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD' });
    expect(q.valid).toBe(false);
  });
});

describe('coupons', () => {
  function dbWithCoupon(coupon: unknown) {
    return {
      cart: { findUnique: async () => ({ id: 'cart1', items: [item(5)] }) },
      storeSettings: { upsert: async () => settings },
      deliveryZone: { findUnique: async () => null },
      coupon: { findUnique: async () => coupon },
      couponRedemption: { count: async () => 0 },
    } as unknown as PrismaClient;
  }
  const validCoupon = {
    id: 'c1',
    code: 'FRESH10',
    isActive: true,
    type: 'PERCENTAGE',
    value: new Decimal('10'),
    minOrderAmount: null,
    maxDiscountAmount: null,
    usageLimit: null,
    usageLimitPerUser: null,
    timesRedeemed: 0,
    startsAt: new Date('2020-01-01'),
    endsAt: null,
  };

  it('applies a valid percentage coupon to the subtotal', async () => {
    const svc = createCheckoutService({ db: dbWithCoupon(validCoupon), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'fresh10' });
    // 10% of 5000 = 500
    expect(q.discountTotal).toBe('500.00');
    expect(q.total).toBe('7000.00');
    expect(q.coupon?.code).toBe('FRESH10');
  });

  it('caps the discount at maxDiscountAmount', async () => {
    const svc = createCheckoutService({
      db: dbWithCoupon({ ...validCoupon, maxDiscountAmount: new Decimal('100') }),
      ...deps,
    });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'FRESH10' });
    expect(q.discountTotal).toBe('100.00');
  });

  it('never lets a fixed coupon exceed the order value', async () => {
    const svc = createCheckoutService({
      db: dbWithCoupon({ ...validCoupon, type: 'FIXED_AMOUNT', value: new Decimal('999999') }),
      ...deps,
    });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'FRESH10' });
    expect(q.discountTotal).toBe('5000.00');
    expect(q.total).toBe('2500.00');
  });

  it('reports (not throws) invalid coupons on quotes', async () => {
    const svc = createCheckoutService({ db: dbWithCoupon(null), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'NOPE' });
    expect(q.coupon).toBeNull();
    expect(q.couponError).toContain('invalid');
    expect(q.discountTotal).toBe('0.00');
  });

  it('rejects expired coupons', async () => {
    const expired = { ...validCoupon, endsAt: new Date('2020-06-01') };
    const svc = createCheckoutService({ db: dbWithCoupon(expired), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'FRESH10' });
    expect(q.couponError).toContain('expired');
  });

  it('rejects exhausted usage limits', async () => {
    const used = { ...validCoupon, usageLimit: 5, timesRedeemed: 5 };
    const svc = createCheckoutService({ db: dbWithCoupon(used), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'FRESH10' });
    expect(q.couponError).toContain('usage limit');
  });

  it('enforces the minimum order amount', async () => {
    const withMin = { ...validCoupon, minOrderAmount: new Decimal('99999') };
    const svc = createCheckoutService({ db: dbWithCoupon(withMin), ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', couponCode: 'FRESH10' });
    expect(q.couponError).toContain('minimum order');
  });
});

describe('delivery zones', () => {
  it('uses a zone fee when the state has an active zone', async () => {
    const db = {
      cart: { findUnique: async () => ({ id: 'cart1', items: [item(5)] }) },
      storeSettings: { upsert: async () => settings },
      deliveryZone: {
        findUnique: async () => ({ deliveryFee: new Decimal('4000'), isActive: true }),
      },
    } as unknown as PrismaClient;
    const svc = createCheckoutService({ db, ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', state: 'Lagos' });
    expect(q.deliveryFee).toBe('4000.00');
    // Express = 2× the zone fee.
    const q2 = await svc.getQuote('cart1', { deliveryMethod: 'EXPRESS', state: 'Lagos' });
    expect(q2.deliveryFee).toBe('8000.00');
  });

  it('falls back to the global fee when the zone is inactive or absent', async () => {
    const db = {
      cart: { findUnique: async () => ({ id: 'cart1', items: [item(5)] }) },
      storeSettings: { upsert: async () => settings },
      deliveryZone: {
        findUnique: async () => ({ deliveryFee: new Decimal('4000'), isActive: false }),
      },
    } as unknown as PrismaClient;
    const svc = createCheckoutService({ db, ...deps });
    const q = await svc.getQuote('cart1', { deliveryMethod: 'STANDARD', state: 'Lagos' });
    expect(q.deliveryFee).toBe('2500.00');
  });
});
