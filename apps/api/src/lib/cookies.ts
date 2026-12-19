import type { Response } from 'express';
import { GUEST_CART_COOKIE, SESSION_COOKIE } from '@bubblerush/shared';
import { env } from '../config/env.js';

const secure = env.NODE_ENV === 'production';
const sameSite = env.COOKIE_SAME_SITE;

export function setSessionCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite,
    secure,
    expires: expiresAt,
    path: '/',
  });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, { httpOnly: true, sameSite, secure, path: '/' });
}

export function setGuestCartCookie(res: Response, guestToken: string, expiresAt: Date) {
  res.cookie(GUEST_CART_COOKIE, guestToken, {
    httpOnly: true,
    sameSite,
    secure,
    expires: expiresAt,
    path: '/',
  });
}

export function clearGuestCartCookie(res: Response) {
  res.clearCookie(GUEST_CART_COOKIE, { httpOnly: true, sameSite, secure, path: '/' });
}
