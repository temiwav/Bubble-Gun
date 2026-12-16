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
    const q = await svc.getQuote('cart1', 'STANDARD');
    expect(q.subtotal).toBe('5000.00');
    expect(q.deliveryFee).toBe('2500.00');
    expect(q.total).toBe('7500.00');
    expect(q.deliveryEstimate).toBe('3–7 business days');
  });

  it('charges express at twice the standard fee', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', 'EXPRESS');
    expect(q.deliveryFee).toBe('5000.00');
    expect(q.total).toBe('10000.00');
  });

  it('uses the configured pickup fee and estimate', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', 'STORE_PICKUP');
    expect(q.deliveryFee).toBe('0.00');
    expect(q.deliveryEstimate).toBe('About 6 hours');
  });

  it('resolves wholesale tiers server-side', async () => {
    const svc = createCheckoutService({ db: cartWith([item(12)]), ...deps });
    const q = await svc.getQuote('cart1', 'STANDARD');
    expect(q.items[0]!.unitPrice).toBe('900.00');
    expect(q.subtotal).toBe('10800.00');
  });

  it('computes the COD commitment fee and balance', async () => {
    const svc = createCheckoutService({ db: cartWith([item(5)]), ...deps });
    const q = await svc.getQuote('cart1', 'STANDARD');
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
    const q = await svc.getQuote('cart1', 'STORE_PICKUP');
    // total 50 → 20% = 10 < ₦100 minimum → COD disabled
    expect(q.paymentOptions.payOnDelivery.enabled).toBe(false);
    expect(q.paymentOptions.payOnDelivery.disabledReason).toContain('₦100');
  });

  it('marks the cart invalid when minimum quantity is unmet', async () => {
    const svc = createCheckoutService({ db: cartWith([item(2)]), ...deps });
    const q = await svc.getQuote('cart1', 'STANDARD');
    expect(q.valid).toBe(false);
  });
});
