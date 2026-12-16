import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import type { User } from '@prisma/client';
import { SESSION_COOKIE } from '@bubblerush/shared';
import { attachUser, requireRole } from './auth.js';
import { hashToken } from '../lib/tokens.js';

function mockRes(user?: Partial<User>): Response {
  return { locals: { user } } as unknown as Response;
}
const req = {} as Request;

describe('requireRole', () => {
  it('rejects anonymous requests with 401', () => {
    const next = vi.fn();
    requireRole('ADMIN')(req, mockRes(), next);
    expect(next.mock.calls[0]![0]).toMatchObject({ statusCode: 401 });
  });

  it('rejects CUSTOMER for STAFF routes', () => {
    const next = vi.fn();
    requireRole('STAFF')(req, mockRes({ role: 'CUSTOMER' }), next);
    expect(next.mock.calls[0]![0]).toMatchObject({ statusCode: 403 });
  });

  it('allows STAFF and ADMIN through STAFF routes', () => {
    for (const role of ['STAFF', 'ADMIN'] as const) {
      const next = vi.fn();
      requireRole('STAFF')(req, mockRes({ role }), next);
      expect(next).toHaveBeenCalledWith();
    }
  });

  it('rejects STAFF for ADMIN-only routes', () => {
    const next = vi.fn();
    requireRole('ADMIN')(req, mockRes({ role: 'STAFF' }), next);
    expect(next.mock.calls[0]![0]).toMatchObject({ statusCode: 403 });
  });
});

function fakeDb(session: unknown) {
  return {
    session: {
      findUnique: vi.fn(async () => session),
      update: vi.fn(async () => ({})),
    },
  } as never;
}

function sessionReq(token?: string): Request {
  return { cookies: token ? { [SESSION_COOKIE]: token } : {} } as unknown as Request;
}

const activeSession = {
  id: 'sess-1',
  revokedAt: null,
  expiresAt: new Date(Date.now() + 60_000),
  user: { id: 'u1', role: 'CUSTOMER', isActive: true },
};

describe('attachUser', () => {
  it('does nothing without a session cookie', async () => {
    const res = mockRes();
    const next = vi.fn();
    await attachUser({ db: fakeDb(null) })(sessionReq(), res, next);
    expect(next).toHaveBeenCalledWith();
    expect(res.locals.user).toBeUndefined();
  });

  it('attaches the user for a valid session', async () => {
    const db = fakeDb(activeSession);
    const res = mockRes();
    const next = vi.fn();
    await attachUser({ db })(sessionReq('raw-token'), res, next);
    expect(res.locals.user).toMatchObject({ id: 'u1' });
    expect(res.locals.sessionId).toBe('sess-1');
  });

  it('ignores an expired session', async () => {
    const res = mockRes();
    const next = vi.fn();
    await attachUser({
      db: fakeDb({ ...activeSession, expiresAt: new Date(Date.now() - 1000) }),
    })(sessionReq('raw-token'), res, next);
    expect(res.locals.user).toBeUndefined();
  });

  it('ignores a revoked session', async () => {
    const res = mockRes();
    await attachUser({ db: fakeDb({ ...activeSession, revokedAt: new Date() }) })(
      sessionReq('raw-token'),
      res,
      vi.fn(),
    );
    expect(res.locals.user).toBeUndefined();
  });

  it('ignores a session whose user is deactivated', async () => {
    const res = mockRes();
    await attachUser({
      db: fakeDb({ ...activeSession, user: { ...activeSession.user, isActive: false } }),
    })(sessionReq('raw-token'), res, vi.fn());
    expect(res.locals.user).toBeUndefined();
  });

  it('looks up sessions by token hash, not the raw token', async () => {
    const db = fakeDb(null);
    await attachUser({ db })(sessionReq('raw-token'), mockRes(), vi.fn());
    expect(
      (db as { session: { findUnique: ReturnType<typeof vi.fn> } }).session.findUnique,
    ).toHaveBeenCalledWith({
      where: { tokenHash: hashToken('raw-token') },
      include: { user: true },
    });
  });
});
