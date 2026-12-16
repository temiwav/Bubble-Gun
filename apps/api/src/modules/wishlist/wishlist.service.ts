import type { PrismaClient } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';

export function createWishlistService(db: PrismaClient) {
  async function getOrCreateWishlist(userId: string) {
    return db.wishlist.upsert({ where: { userId }, create: { userId }, update: {} });
  }

  async function addProduct(userId: string, productId: string) {
    const product = await db.product.findUnique({ where: { id: productId } });
    if (!product || product.status !== 'ACTIVE') {
      throw HttpError.notFound('This product is not available');
    }
    const wishlist = await getOrCreateWishlist(userId);
    await db.wishlistItem.upsert({
      where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
      create: { wishlistId: wishlist.id, productId },
      update: {},
    });
    return wishlist;
  }

  async function removeProduct(userId: string, productId: string) {
    const wishlist = await db.wishlist.findUnique({ where: { userId } });
    if (!wishlist) return;
    await db.wishlistItem.deleteMany({ where: { wishlistId: wishlist.id, productId } });
  }

  async function listProducts(userId: string) {
    const wishlist = await db.wishlist.findUnique({
      where: { userId },
      include: {
        items: {
          orderBy: { createdAt: 'desc' },
          include: {
            product: {
              include: {
                images: { orderBy: { sortOrder: 'asc' }, take: 1 },
                priceTiers: { orderBy: { minQuantity: 'asc' } },
                variants: { where: { isActive: true }, orderBy: { createdAt: 'asc' } },
              },
            },
          },
        },
      },
    });
    return wishlist?.items.map((item) => item.product) ?? [];
  }

  /** Merge a guest (localStorage) wishlist into the user's persisted wishlist on login. */
  async function mergeGuestWishlist(userId: string, productIds: string[]) {
    const wishlist = await getOrCreateWishlist(userId);
    const products = await db.product.findMany({
      where: { id: { in: productIds }, status: 'ACTIVE' },
      select: { id: true },
    });
    for (const { id: productId } of products) {
      await db.wishlistItem.upsert({
        where: { wishlistId_productId: { wishlistId: wishlist.id, productId } },
        create: { wishlistId: wishlist.id, productId },
        update: {},
      });
    }
    return listProducts(userId);
  }

  return { addProduct, removeProduct, listProducts, mergeGuestWishlist, getOrCreateWishlist };
}

export type WishlistService = ReturnType<typeof createWishlistService>;
