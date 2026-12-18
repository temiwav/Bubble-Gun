import { describe, expect, it } from 'vitest';
import { Decimal } from '@prisma/client/runtime/library';
import type { PrismaClient, User } from '@prisma/client';
import { createManagementService, resolveDateRange } from './management.service.js';
import { HttpError } from '../../lib/http-error.js';

const adminUser = { id: 'admin-1', role: 'ADMIN' } as User;

// ── Date range ──────────────────────────────────────────────────

describe('resolveDateRange', () => {
  it('resolves today/7d/30d/month without client dates', () => {
    for (const range of ['today', '7d', '30d', 'month'] as const) {
      const { from, to } = resolveDateRange({ range, page: 1, pageSize: 20 });
      expect(from.getTime()).toBeLessThan(to.getTime());
    }
  });
  it('resolves a custom inclusive range', () => {
    const { from, to } = resolveDateRange({
      range: 'custom',
      from: '2026-01-01',
      to: '2026-01-31',
      page: 1,
      pageSize: 20,
    });
    expect(from.toISOString()).toContain('2026-01-01');
    expect(to.getTime()).toBeGreaterThan(from.getTime());
  });
  it('rejects custom without dates and inverted ranges', () => {
    expect(() => resolveDateRange({ range: 'custom', page: 1, pageSize: 20 })).toThrow(HttpError);
    expect(() =>
      resolveDateRange({
        range: 'custom',
        from: '2026-02-01',
        to: '2026-01-01',
        page: 1,
        pageSize: 20,
      }),
    ).toThrow(HttpError);
  });
});

// ── Refunds ─────────────────────────────────────────────────────

function dbWithPayment(payment: unknown) {
  return {
    payment: {
      findUnique: async () => payment,
      update: async () => ({}),
      findUniqueOrThrow: async () => payment,
    },
    refund: {
      create: async (a: { data: unknown }) => a.data,
      update: async (a: { data: unknown }) => a.data,
      findUnique: async () => null,
    },
    order: { update: async () => ({}) },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) =>
      typeof fn === 'function' ? fn(dbWithPayment(payment)) : Promise.all(fn),
  } as unknown as PrismaClient;
}

const paidPayment = {
  id: 'pay-1',
  orderId: 'ord-1',
  amount: new Decimal('10000.00'),
  amountRefunded: new Decimal('0'),
  status: 'SUCCEEDED',
  purpose: 'FULL_PAYMENT',
  provider: 'BACHS',
  providerChargeId: 'chg_1',
  refunds: [],
  order: { id: 'ord-1', orderNumber: 'BR-2026-0000001' },
};

describe('refund requests', () => {
  it('rejects refunds on unverified payments', async () => {
    const svc = createManagementService({
      db: dbWithPayment({ ...paidPayment, status: 'PENDING' }),
    });
    await expect(
      svc.requestRefund({ paymentId: 'pay-1', amount: '100.00', reason: 'x'.repeat(5) }, 'admin-1'),
    ).rejects.toThrow(HttpError);
  });

  it('rejects refunds exceeding the refundable amount', async () => {
    const svc = createManagementService({ db: dbWithPayment(paidPayment) });
    await expect(
      svc.requestRefund({ paymentId: 'pay-1', amount: '10000.01', reason: 'too big' }, 'admin-1'),
    ).rejects.toThrow('refundable amount');
  });

  it('subtracts pending+existing refunds from the refundable amount', async () => {
    const withPending = {
      ...paidPayment,
      amountRefunded: new Decimal('6000.00'),
      refunds: [{ amount: new Decimal('3000.00'), status: 'REQUESTED' }],
    };
    const svc = createManagementService({ db: dbWithPayment(withPending) });
    await expect(
      svc.requestRefund({ paymentId: 'pay-1', amount: '1000.01', reason: 'too big' }, 'admin-1'),
    ).rejects.toThrow();
    const ok = await svc.requestRefund(
      { paymentId: 'pay-1', amount: '1000.00', reason: 'fine' },
      'admin-1',
    );
    expect(ok.amount).toBe('1000.00');
  });

  it('rejects missing payments', async () => {
    const svc = createManagementService({ db: dbWithPayment(null) });
    await expect(
      svc.requestRefund({ paymentId: 'x', amount: '1.00', reason: 'r' }, 'a'),
    ).rejects.toThrow('not found');
  });
});

describe('refund review', () => {
  const baseRefund = {
    id: 'r1',
    status: 'REQUESTED',
    amount: new Decimal('100'),
    orderId: 'ord-1',
    paymentId: 'pay-1',
    payment: { provider: 'OFFLINE', providerChargeId: null },
  };
  function dbWithRefund(refund: unknown) {
    const tx = {
      refund: {
        update: async (a: { data: unknown }) => ({ ...baseRefund, ...(a.data as object) }),
      },
      payment: {
        update: async () => ({}),
        findUniqueOrThrow: async () => ({
          amount: new Decimal('1000'),
          amountRefunded: new Decimal('100'),
        }),
      },
      order: { update: async () => ({}) },
    };
    return {
      refund: {
        findUnique: async () => refund,
        update: async (a: { data: unknown }) => ({ ...baseRefund, ...(a.data as object) }),
      },
      $transaction: async (fn: (t: unknown) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaClient;
  }

  it('rejects review of a terminal refund', async () => {
    const svc = createManagementService({
      db: dbWithRefund({ ...baseRefund, status: 'SUCCEEDED' }),
    });
    await expect(svc.reviewRefund('r1', { decision: 'APPROVE' }, adminUser)).rejects.toThrow(
      'already SUCCEEDED',
    );
  });

  it('records a rejection with the reviewer', async () => {
    const svc = createManagementService({ db: dbWithRefund(baseRefund) });
    const r = await svc.reviewRefund('r1', { decision: 'REJECT', note: 'not eligible' }, adminUser);
    expect(r.status).toBe('REJECTED');
  });

  it('marks an offline refund SUCCEEDED after explicit staff approval', async () => {
    const svc = createManagementService({ db: dbWithRefund(baseRefund) });
    const r = await svc.reviewRefund(
      'r1',
      { decision: 'APPROVE', note: 'bank transfer done' },
      adminUser,
    );
    expect(r.status).toBe('SUCCEEDED');
  });
});

// ── Staff ───────────────────────────────────────────────────────

function dbWithStaff(target: unknown, otherAdmins = 0) {
  return {
    user: {
      findUnique: async () => target,
      count: async () => otherAdmins,
      update: async (a: { data: unknown }) => ({ ...(target as object), ...(a.data as object) }),
    },
    session: { updateMany: async () => ({ count: 1 }) },
  } as unknown as PrismaClient;
}

describe('staff role changes', () => {
  const staff = { id: 's1', email: 's@x.ng', role: 'STAFF', isActive: true };

  it('blocks changing your own role or deactivating yourself', async () => {
    const svc = createManagementService({ db: dbWithStaff({ ...staff, role: 'ADMIN' }) });
    const self = { id: 's1', role: 'ADMIN' } as User;
    await expect(svc.updateStaff('s1', { role: 'MANAGER' }, self)).rejects.toThrow('your own role');
    await expect(svc.updateStaff('s1', { isActive: false }, self)).rejects.toThrow('your own role');
  });

  it('protects the last active administrator', async () => {
    const svc = createManagementService({ db: dbWithStaff({ ...staff, role: 'ADMIN' }, 0) });
    await expect(svc.updateStaff('s1', { role: 'MANAGER' }, adminUser)).rejects.toThrow(
      'last active administrator',
    );
    await expect(svc.updateStaff('s1', { isActive: false }, adminUser)).rejects.toThrow(
      'last active administrator',
    );
  });

  it('allows demoting an admin when another admin remains', async () => {
    const svc = createManagementService({ db: dbWithStaff({ ...staff, role: 'ADMIN' }, 1) });
    const { updated, before } = await svc.updateStaff('s1', { role: 'MANAGER' }, adminUser);
    expect(updated.role).toBe('MANAGER');
    expect(before.role).toBe('ADMIN');
  });
});

// ── Inventory adjustments ───────────────────────────────────────

describe('inventory adjustments', () => {
  it('rejects adjustments that would take stock below zero', async () => {
    const db = { $queryRaw: async () => [] } as unknown as PrismaClient;
    const svc = createManagementService({ db });
    await expect(
      svc.adjustInventory('v1', { delta: -50, reason: 'DAMAGED' }, 'admin-1'),
    ).rejects.toThrow('below zero');
  });
});

// ── CSV reports ─────────────────────────────────────────────────

describe('reports', () => {
  it('exports the payments report as CSV with headers', async () => {
    const payments = [
      {
        id: 'p1',
        reference: 'BR-PAY-1',
        provider: 'BACHS',
        purpose: 'FULL_PAYMENT',
        status: 'SUCCEEDED',
        amount: new Decimal('5000'),
        amountRefunded: new Decimal('0'),
        createdAt: new Date('2026-01-02'),
        paidAt: new Date('2026-01-02'),
        collectionChannel: null,
        order: { orderNumber: 'BR-2026-0000001' },
      },
    ];
    const db = { payment: { findMany: async () => payments } } as unknown as PrismaClient;
    const svc = createManagementService({ db });
    const { csv, filename } = await svc.getReport({
      report: 'payments',
      range: '30d',
      page: 1,
      pageSize: 20,
    });
    expect(filename).toContain('payments');
    expect(csv).toContain('reference,order,provider');
    expect(csv).toContain('BR-PAY-1');
    expect(csv).toContain('5000.00');
  });
});
