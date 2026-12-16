import { Router, type Request, type Response } from 'express';
import { GUEST_CART_COOKIE, addCartItemSchema, updateCartItemSchema } from '@bubblerush/shared';
import { env } from '../../config/env.js';
import { setGuestCartCookie } from '../../lib/cookies.js';
import { validate } from '../../middleware/validate.js';
import type { CartService } from './cart.service.js';

export function createCartRouter(cart: CartService): Router {
  const router = Router();

  /** Resolves the caller's cart (user or guest cookie), creating guest carts on demand. */
  async function currentCart(req: Request, res: Response) {
    const guestToken = req.cookies?.[GUEST_CART_COOKIE] as string | undefined;
    const { cart: record, guestToken: newGuestToken } = await cart.getOrCreateCart(
      res.locals.user?.id,
      guestToken,
    );
    if (newGuestToken) {
      setGuestCartCookie(
        res,
        newGuestToken,
        record.expiresAt ?? new Date(Date.now() + env.GUEST_CART_TTL_DAYS * 86400_000),
      );
    }
    return record;
  }

  router.get('/', async (req, res) => {
    const record = await currentCart(req, res);
    res.json({ data: await cart.buildCartView(record.id) });
  });

  router.post('/items', validate({ body: addCartItemSchema }), async (req, res) => {
    const { variantId, quantity } = res.locals.validated!.body as {
      variantId: string;
      quantity: number;
    };
    const record = await currentCart(req, res);
    await cart.addItem(record.id, variantId, quantity);
    res.status(201).json({ data: await cart.buildCartView(record.id) });
  });

  router.patch('/items/:id', validate({ body: updateCartItemSchema }), async (req, res) => {
    const { quantity } = res.locals.validated!.body as { quantity: number };
    const record = await currentCart(req, res);
    await cart.updateItem(record.id, req.params.id!, quantity);
    res.json({ data: await cart.buildCartView(record.id) });
  });

  router.delete('/items/:id', async (req, res) => {
    const record = await currentCart(req, res);
    await cart.removeItem(record.id, req.params.id!);
    res.json({ data: await cart.buildCartView(record.id) });
  });

  return router;
}
