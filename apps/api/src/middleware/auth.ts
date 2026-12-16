import type { RequestHandler } from 'express';
import type { PrismaClient, User } from '@prisma/client';
import { SESSION_COOKIE, type UserRole } from '@bubblerush/shared';
import { HttpError } from '../lib/http-error.js';
import { hashToken } from '../lib/tokens.js';

const ROLE_RANK: Record<UserRole, number> = { CUSTOMER: 0, STAFF: 1, ADMIN: 2 };

export type AuthDeps = { db: PrismaClient };

/**
 * Resolves the session cookie (if present) into `res.locals.user` and
 * `res.locals.sessionId`. Never rejects on its own — use requireAuth/requireRole.
 */
export function attachUser({ db }: AuthDeps): RequestHandler {
  return async (req, res, next) => {
    const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
    if (!token) return next();
    try {
      const session = await db.session.findUnique({
        where: { tokenHash: hashToken(token) },
        include: { user: true },
      });
      if (!session || session.revokedAt || session.expiresAt <= new Date()) return next();
      if (!session.user.isActive) return next();
      res.locals.user = session.user;
      res.locals.sessionId = session.id;
      // Sliding-window bookkeeping; intentionally fire-and-forget.
      void db.session
        .update({ where: { id: session.id }, data: { lastUsedAt: new Date() } })
        .catch(() => undefined);
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function requireAuth(): RequestHandler {
  return (_req, res, next) => {
    if (!res.locals.user) return next(HttpError.unauthorized());
    next();
  };
}

/** Role-based authorization. requireRole('STAFF') allows STAFF and ADMIN. */
export function requireRole(minimum: UserRole): RequestHandler {
  return (_req, res, next) => {
    const user = res.locals.user as User | undefined;
    if (!user) return next(HttpError.unauthorized());
    if (ROLE_RANK[user.role] < ROLE_RANK[minimum]) {
      return next(HttpError.forbidden());
    }
    next();
  };
}
