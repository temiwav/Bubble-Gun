import { Router } from 'express';
import { requireAuth } from '../../middleware/auth.js';
import { HttpError } from '../../lib/http-error.js';
import type { WishlistService } from './wishlist.service.js';

export function createWishlistRouter(wishlist: WishlistService): Router {
  const router = Router();
  router.use(requireAuth());

  router.get('/', async (_req, res) => {
    res.json({ data: await wishlist.listProducts(res.locals.user!.id) });
  });

  router.post('/items/:productId', async (req, res) => {
    await wishlist.addProduct(res.locals.user!.id, req.params.productId);
    res.status(201).json({ data: { success: true } });
  });

  router.delete('/items/:productId', async (req, res) => {
    if (!req.params.productId) throw HttpError.badRequest('productId required');
    await wishlist.removeProduct(res.locals.user!.id, req.params.productId);
    res.json({ data: { success: true } });
  });

  return router;
}
