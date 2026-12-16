import type { Cart, PrismaClient } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../lib/http-error.js';
import { generateToken } from '../../lib/tokens.js';
import { resolveUnitPrice } from '../pricing/pricing.service.js';

const CART_INCLUDE = {
  items: {
    orderBy: { createdAt: 'asc' as const },
    include: {
      variant: {
        include: {
          inventory: true,
          images: { orderBy: { sortOrder: 'asc' as const }, take: 1 },
          product: {
            include: {
              priceTiers: { orderBy: { minQuantity: 'asc' as const } },
              images: { orderBy: { sortOrder: 'asc' as const }, take: 1 },
            },
          },
        },
      },
    },
  },
};

export type CartDeps = { db: PrismaClient; guestCartTtlDays: number };

export function createCartService({ db, guestCartTtlDays }: CartDeps) {
  /**
   * Returns the active cart for a signed-in user or a guest token, creating one
   * (and for guests a fresh token) when absent.
   */
  async function getOrCreateCart(
    userId: string | undefined,
    guestToken: string | undefined,
  ): Promise<{ cart: Cart; guestToken?: string }> {
    if (userId) {
      const cart = await db.cart.upsert({
        where: { userId },
        create: { userId },
        update: {},
      });
      return { cart };
    }
    if (guestToken) {
      const existing = await db.cart.findUnique({ where: { guestToken } });
      if (existing) return { cart: existing };
    }
    const newToken = generateToken();
    const cart = await db.cart.create({
      data: {
        guestToken: newToken,
        expiresAt: new Date(Date.now() + guestCartTtlDays * 24 * 60 * 60 * 1000),
      },
    });
    return { cart, guestToken: newToken };
  }

  async function addItem(cartId: string, variantId: string, quantity: number) {
    const variant = await db.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });
    if (!variant || !variant.isActive || variant.product.status !== 'ACTIVE') {
      throw HttpError.notFound('This product is not available');
    }
    return db.cartItem.upsert({
      where: { cartId_variantId: { cartId, variantId } },
      create: { cartId, variantId, quantity },
      update: { quantity: { increment: quantity } },
    });
  }

  async function updateItem(cartId: string, itemId: string, quantity: number) {
    const item = await db.cartItem.findFirst({ where: { id: itemId, cartId } });
    if (!item) throw HttpError.notFound('Cart item not found');
    if (quantity === 0) {
      await db.cartItem.delete({ where: { id: item.id } });
      return null;
    }
    return db.cartItem.update({ where: { id: item.id }, data: { quantity } });
  }

  async function removeItem(cartId: string, itemId: string) {
    const item = await db.cartItem.findFirst({ where: { id: itemId, cartId } });
    if (!item) throw HttpError.notFound('Cart item not found');
    await db.cartItem.delete({ where: { id: item.id } });
  }

  /**
   * Reads the cart with server-computed pricing. Wholesale tiers are resolved from
   * the combined quantity across all variants of each product; prices submitted by
   * the frontend are never used.
   */
  async function buildCartView(cartId: string) {
    const cart = await db.cart.findUnique({ where: { id: cartId }, include: CART_INCLUDE });
    if (!cart) throw HttpError.notFound('Cart not found');

    // Aggregate quantity per product across variants — this drives tier selection
    // and minimum-order-quantity validation.
    const productQuantities = new Map<string, number>();
    for (const item of cart.items) {
      const productId = item.variant.productId;
      productQuantities.set(productId, (productQuantities.get(productId) ?? 0) + item.quantity);
    }

    let subtotal = new Decimal(0);
    const items = cart.items.map((item) => {
      const { product } = item.variant;
      const combinedQty = productQuantities.get(product.id) ?? item.quantity;
      const priced = resolveUnitPrice(product, item.variant, combinedQty);
      const lineTotal = priced.unitPrice.mul(item.quantity);
      subtotal = subtotal.add(lineTotal);

      const available = item.variant.inventory
        ? item.variant.inventory.quantityOnHand - item.variant.inventory.quantityReserved
        : 0;

      return {
        id: item.id,
        variantId: item.variantId,
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        variantName: item.variant.name,
        sku: item.variant.sku,
        imageUrl: item.variant.images[0]?.url ?? product.images[0]?.url ?? null,
        quantity: item.quantity,
        combinedProductQuantity: combinedQty,
        unitPrice: priced.unitPrice.toFixed(2),
        baseUnitPrice: (item.variant.priceOverride ?? product.basePrice).toString(),
        appliedTierMinQuantity: priced.appliedTier?.minQuantity ?? null,
        nextTier: priced.nextTier
          ? {
              minQuantity: priced.nextTier.minQuantity,
              unitPrice: priced.nextTier.unitPrice.toFixed(2),
              quantityNeeded: priced.nextTier.quantityNeeded,
            }
          : null,
        lineTotal: lineTotal.toFixed(2),
        minOrderQuantity: product.minOrderQuantity,
        meetsMinimumQuantity: combinedQty >= product.minOrderQuantity,
        stockAvailable: available,
        inStock: available >= item.quantity,
      };
    });

    const distinctProducts = new Set(items.map((i) => i.productId)).size;
    return {
      id: cart.id,
      items,
      itemCount: items.reduce((sum, i) => sum + i.quantity, 0),
      productCount: distinctProducts,
      subtotal: subtotal.toFixed(2),
      total: subtotal.toFixed(2),
      valid: items.every((i) => i.meetsMinimumQuantity && i.inStock),
    };
  }

  /**
   * Merges a guest cart into the user's cart on sign-in: quantities are summed per
   * variant, then the guest cart is deleted.
   */
  async function mergeGuestCart(userId: string, guestToken: string): Promise<void> {
    const guestCart = await db.cart.findUnique({ where: { guestToken } });
    if (!guestCart) return;
    const userCart = await db.cart.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
    const guestItems = await db.cartItem.findMany({ where: { cartId: guestCart.id } });
    for (const item of guestItems) {
      await db.cartItem.upsert({
        where: { cartId_variantId: { cartId: userCart.id, variantId: item.variantId } },
        create: { cartId: userCart.id, variantId: item.variantId, quantity: item.quantity },
        update: { quantity: { increment: item.quantity } },
      });
    }
    await db.cart.delete({ where: { id: guestCart.id } });
  }

  return { getOrCreateCart, addItem, updateItem, removeItem, buildCartView, mergeGuestCart };
}

export type CartService = ReturnType<typeof createCartService>;
