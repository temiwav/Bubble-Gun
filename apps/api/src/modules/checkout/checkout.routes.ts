import { Router, type Request, type Response } from 'express';
import {
  checkoutQuoteSchema,
  createOrderSchema,
  GUEST_CART_COOKIE,
  type CreateOrderInput,
  type CheckoutQuoteInput,
} from '@bubblerush/shared';
import { validate } from '../../middleware/validate.js';
import { HttpError } from '../../lib/http-error.js';
import type { CheckoutService } from './checkout.service.js';

export function createCheckoutRouter(checkout: CheckoutService): Router {
  const router = Router();

  const cartOwner = (req: Request, res: Response) => ({
    user: res.locals.user ?? null,
    guestToken: req.cookies?.[GUEST_CART_COOKIE] as string | undefined,
  });

  /** POST /checkout/quote — server-computed summary for the current cart. */
  router.post('/quote', validate({ body: checkoutQuoteSchema }), async (req, res) => {
    const { user, guestToken } = cartOwner(req, res);
    const cart = await checkout.findCart(user?.id ?? null, guestToken);
    if (!cart) throw HttpError.badRequest('Your cart is empty');
    const input = res.locals.validated!.body as CheckoutQuoteInput;
    const quote = await checkout.getQuote(cart.id, input, user?.id ?? null);
    res.json({ data: quote });
  });

  /** POST /checkout — validate, reserve stock, create order + payment session. */
  router.post('/', validate({ body: createOrderSchema }), async (req, res) => {
    const { user, guestToken } = cartOwner(req, res);
    const input = res.locals.validated!.body as CreateOrderInput;
    const result = await checkout.createOrder(user, guestToken, input);
    res.status(201).json({
      data: {
        order: result.order,
        checkoutUrl: result.checkoutUrl,
        // Guest tracking token — returned once; only its hash is stored.
        guestAccessToken: result.guestAccessToken,
      },
    });
  });

  return router;
}
