import { describe, expect, it, vi } from 'vitest';
import type { Request, Response } from 'express';
import type { User } from '@prisma/client';
import { requireRole } from './auth.js';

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
