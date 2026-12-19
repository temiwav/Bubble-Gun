import { Router, type Request, type Response } from 'express';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  wishlistMergeSchema,
} from '@bubblerush/shared';
import { env } from '../../config/env.js';
import { clearSessionCookie, setSessionCookie } from '../../lib/cookies.js';
import { requireAuth } from '../../middleware/auth.js';
import { authLimiter } from '../../middleware/rate-limit.js';
import { validate } from '../../middleware/validate.js';
import { publicUser, type AuthService } from './auth.service.js';
import type { CartService } from '../cart/cart.service.js';
import type { WishlistService } from '../wishlist/wishlist.service.js';
import type { IntegrationCredentialsService } from '../integrations/integrations.service.js';
import { GUEST_CART_COOKIE } from '@bubblerush/shared';
import { clearGuestCartCookie } from '../../lib/cookies.js';

export type AuthRoutesDeps = {
  auth: AuthService;
  cart: CartService;
  wishlist: WishlistService;
  integrations: IntegrationCredentialsService;
};

export function createAuthRouter({ auth, cart, wishlist, integrations }: AuthRoutesDeps): Router {
  const router = Router();

  const issueSession = async (req: Request, res: Response, userId: string) => {
    const { token, expiresAt } = await auth.createSession(userId, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    setSessionCookie(res, token, expiresAt);
    // Merge any guest cart associated with the guest cookie into the user's cart.
    const guestToken = req.cookies?.[GUEST_CART_COOKIE] as string | undefined;
    if (guestToken) {
      await cart.mergeGuestCart(userId, guestToken);
      clearGuestCartCookie(res);
    }
  };

  const exposeDevTokens = env.EXPOSE_DEV_TOKENS && env.NODE_ENV !== 'production';

  router.post('/register', authLimiter, validate({ body: registerSchema }), async (req, res) => {
    const input = res.locals.validated!.body as Parameters<typeof auth.register>[0];
    const user = await auth.register(input);
    // Fire the verification email (Resend when configured, else logged in dev).
    await auth.requestEmailVerification(user).catch(() => undefined);
    await issueSession(req, res, user.id);
    res.status(201).json({ data: publicUser(user) });
  });

  router.post('/login', authLimiter, validate({ body: loginSchema }), async (req, res) => {
    const input = res.locals.validated!.body as Parameters<typeof auth.login>[0];
    const user = await auth.login(input);
    await issueSession(req, res, user.id);
    res.json({ data: publicUser(user) });
  });

  /** Whether Google sign-in is available (public — used to render the button). */
  router.get('/oauth/providers', async (_req, res) => {
    const googleClientId = await integrations.getGoogleClientId();
    res.json({ data: { google: { enabled: Boolean(googleClientId), clientId: googleClientId } } });
  });

  /** Google sign-in: verify the Google-issued ID token, then issue a session. */
  router.post(
    '/oauth/google',
    authLimiter,
    validate({ body: googleAuthSchema }),
    async (req, res) => {
      const { idToken } = res.locals.validated!.body as { idToken: string };
      const googleClientId = await integrations.getGoogleClientId();
      const user = await auth.loginWithGoogle(idToken, googleClientId ?? '');
      await issueSession(req, res, user.id);
      res.json({ data: publicUser(user) });
    },
  );

  router.post('/logout', requireAuth(), async (_req, res) => {
    await auth.logout(res.locals.sessionId!);
    clearSessionCookie(res);
    res.json({ data: { success: true } });
  });

  router.post(
    '/password/forgot',
    authLimiter,
    validate({ body: forgotPasswordSchema }),
    async (req, res) => {
      const { email } = res.locals.validated!.body as { email: string };
      const token = await auth.requestPasswordReset(email);
      // Always a neutral response — never reveal whether the account exists.
      res.json({
        data: {
          success: true,
          ...(exposeDevTokens && token ? { devToken: token } : {}),
        },
      });
    },
  );

  router.post(
    '/password/reset',
    authLimiter,
    validate({ body: resetPasswordSchema }),
    async (req, res) => {
      const { token, password } = res.locals.validated!.body as { token: string; password: string };
      await auth.resetPassword(token, password);
      res.json({ data: { success: true } });
    },
  );

  router.post('/email/verify/request', requireAuth(), authLimiter, async (_req, res) => {
    const token = await auth.requestEmailVerification(res.locals.user!);
    res.json({
      data: { success: true, ...(exposeDevTokens ? { devToken: token } : {}) },
    });
  });

  router.post('/email/verify', validate({ body: verifyEmailSchema }), async (req, res) => {
    const { token } = res.locals.validated!.body as { token: string };
    await auth.verifyEmail(token);
    res.json({ data: { success: true } });
  });

  router.post(
    '/password/change',
    requireAuth(),
    validate({ body: changePasswordSchema }),
    async (req, res) => {
      await auth.changePassword(res.locals.user!, res.locals.validated!.body as never);
      clearSessionCookie(res);
      res.json({ data: { success: true, message: 'Password changed. Please sign in again.' } });
    },
  );

  /** Merge a guest wishlist (localStorage product ids) into the signed-in user's wishlist. */
  router.post('/wishlist/merge', requireAuth(), async (req, res) => {
    const parsed = wishlistMergeSchema.safeParse(req.body);
    const productIds = parsed.success ? parsed.data.productIds : [];
    const products = await wishlist.mergeGuestWishlist(res.locals.user!.id, productIds);
    res.json({ data: products.map((p) => ({ id: p.id })) });
  });

  return router;
}
