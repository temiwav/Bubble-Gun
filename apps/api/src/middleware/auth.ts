import type { RequestHandler } from 'express';
import type { PrismaClient, User } from '@prisma/client';
import { SESSION_COOKIE, type UserRole } from '@bubblerush/shared';
import { HttpError } from '../lib/http-error.js';
import { hashToken } from '../lib/tokens.js';

const ROLE_RANK: Record<UserRole, number> = { CUSTOMER: 0, STAFF: 1, MANAGER: 2, ADMIN: 3 };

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

/** Role-based authorization. requireRole('STAFF') allows STAFF, MANAGER and ADMIN. */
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

/**
 * Granular feature permissions for the admin area. Each feature maps to the
 * minimum role that may use it; ADMIN can do everything.
 */
export const ADMIN_PERMISSIONS = {
  dashboard: 'STAFF',
  products: 'STAFF',
  inventory: 'STAFF',
  orders: 'STAFF',
  customers: 'STAFF',
  reports: 'STAFF',
  payments: 'MANAGER',
  refunds: 'MANAGER',
  promotions: 'MANAGER',
  deliverySettings: 'MANAGER',
  auditLog: 'MANAGER',
  businessSettings: 'ADMIN',
  staffManagement: 'ADMIN',
} as const satisfies Record<string, UserRole>;

export type AdminPermission = keyof typeof ADMIN_PERMISSIONS;

/** requirePerm('refunds') allows MANAGER and ADMIN (not STAFF). */
export function requirePerm(permission: AdminPermission): RequestHandler {
  return requireRole(ADMIN_PERMISSIONS[permission]);
}
