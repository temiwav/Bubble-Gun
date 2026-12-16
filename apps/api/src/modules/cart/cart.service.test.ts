import { describe, expect, it } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';
import type { PrismaClient } from '@prisma/client';
import { createCartService } from './cart.service.js';

function makeVariant(
  id: string,
  productId: string,
  quantity: number,
  priceOverride: string | null,
  stock = 100,
) {
  return {
    id,
    cartId: 'cart1',
    variantId: id,
    quantity,
    variant: {
      id,
      productId,
      name: `Variant ${id}`,
      sku: `SKU-${id}`,
      priceOverride: priceOverride ? new Decimal(priceOverride) : null,
      isActive: true,
      inventory: { quantityOnHand: stock, quantityReserved: 0 },
      images: [],
      product: {
        id: productId,
        name: 'Bubble Gun',
        slug: 'bubble-gun',
        status: 'ACTIVE',
        basePrice: new Decimal('100.00'),
        minOrderQuantity: 5,
        images: [],
        priceTiers: [
          { minQuantity: 10, unitPrice: new Decimal('90.00') },
          { minQuantity: 20, unitPrice: new Decimal('80.00') },
        ],
      },
    },
  };
}

function fakeDb(cart: unknown) {
  return { cart: { findUnique: async () => cart } } as unknown as PrismaClient;
}

const serviceDeps = { guestCartTtlDays: 30 };

describe('cart service: buildCartView', () => {
  it('aggregates quantity across variants for tier selection', async () => {
    const cart = {
      id: 'cart1',
      items: [makeVariant('v1', 'p1', 6, null), makeVariant('v2', 'p1', 5, '110.00')],
    };
    const svc = createCartService({ db: fakeDb(cart), ...serviceDeps });
    const view = await svc.buildCartView('cart1');

    // combined quantity = 11 → 10+ tier at 90.00 applies to BOTH lines,
    // including the variant whose priceOverride (110) is higher than base.
    expect(view.items[0]!.combinedProductQuantity).toBe(11);
    expect(view.items[0]!.unitPrice).toBe('90.00');
    expect(view.items[1]!.unitPrice).toBe('90.00');
    expect(view.items[0]!.appliedTierMinQuantity).toBe(10);
    expect(view.items[0]!.nextTier).toMatchObject({ minQuantity: 20, quantityNeeded: 9 });
    expect(view.subtotal).toBe('990.00');
    expect(view.total).toBe('990.00');
    expect(view.valid).toBe(true);
  });

  it('flags products below the combined minimum order quantity', async () => {
    const cart = {
      id: 'cart1',
      items: [makeVariant('v1', 'p1', 2, null), makeVariant('v2', 'p1', 2, null)],
    };
    const svc = createCartService({ db: fakeDb(cart), ...serviceDeps });
    const view = await svc.buildCartView('cart1');
    expect(view.items[0]!.meetsMinimumQuantity).toBe(false);
    expect(view.valid).toBe(false);
  });

  it('uses variant priceOverride when no tier qualifies', async () => {
    const cart = { id: 'cart1', items: [makeVariant('v1', 'p1', 6, '110.00')] };
    const svc = createCartService({ db: fakeDb(cart), ...serviceDeps });
    const view = await svc.buildCartView('cart1');
    expect(view.items[0]!.unitPrice).toBe('110.00');
    expect(view.subtotal).toBe('660.00');
  });

  it('flags insufficient stock', async () => {
    const cart = { id: 'cart1', items: [makeVariant('v1', 'p1', 10, null, 3)] };
    const svc = createCartService({ db: fakeDb(cart), ...serviceDeps });
    const view = await svc.buildCartView('cart1');
    expect(view.items[0]!.inStock).toBe(false);
    expect(view.valid).toBe(false);
  });
});

describe('cart service: mergeGuestCart', () => {
  it('sums quantities per variant into the user cart and deletes the guest cart', async () => {
    const carts = new Map<string, { id: string; userId?: string; guestToken?: string }>([
      ['guest-cart', { id: 'guest-cart', guestToken: 'gtok' }],
      ['user-cart', { id: 'user-cart', userId: 'u1' }],
    ]);
    const items: { id: string; cartId: string; variantId: string; quantity: number }[] = [
      { id: 'i1', cartId: 'guest-cart', variantId: 'v1', quantity: 3 },
      { id: 'i2', cartId: 'guest-cart', variantId: 'v2', quantity: 2 },
      { id: 'i3', cartId: 'user-cart', variantId: 'v1', quantity: 4 },
    ];
    let nextId = 4;

    const db = {
      cart: {
        findUnique: async ({ where }: { where: { guestToken?: string; userId?: string } }) =>
          [...carts.values()].find(
            (c) => c.guestToken === where.guestToken || c.userId === where.userId,
          ) ?? null,
        upsert: async ({ where }: { where: { userId: string } }) =>
          [...carts.values()].find((c) => c.userId === where.userId)!,
        delete: async ({ where }: { where: { id: string } }) => {
          carts.delete(where.id);
        },
      },
      cartItem: {
        findMany: async ({ where }: { where: { cartId: string } }) =>
          items.filter((i) => i.cartId === where.cartId),
        upsert: async ({
          where,
          create,
          update,
        }: {
          where: { cartId_variantId: { cartId: string; variantId: string } };
          create: { cartId: string; variantId: string; quantity: number };
          update: { quantity: { increment: number } };
        }) => {
          const { cartId, variantId } = where.cartId_variantId;
          const existing = items.find((i) => i.cartId === cartId && i.variantId === variantId);
          if (existing) existing.quantity += update.quantity.increment;
          else items.push({ id: `i${nextId++}`, ...create });
        },
      },
    } as unknown as PrismaClient;

    const svc = createCartService({ db, ...serviceDeps });
    await svc.mergeGuestCart('u1', 'gtok');

    const userItems = items.filter((i) => i.cartId === 'user-cart');
    expect(userItems.find((i) => i.variantId === 'v1')?.quantity).toBe(7); // 4 + 3 merged
    expect(userItems.find((i) => i.variantId === 'v2')?.quantity).toBe(2); // new line
    expect(carts.has('guest-cart')).toBe(false); // guest cart deleted
  });
});
