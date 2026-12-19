import { describe, expect, it } from 'vitest';
import argon2 from 'argon2';
import type { PrismaClient, User } from '@prisma/client';
import { HttpError } from '../../lib/http-error.js';
import { hashToken } from '../../lib/tokens.js';
import { createAuthService } from './auth.service.js';

/** Tiny in-memory stand-in for the tables auth.service touches. */
function fakeDb() {
  const users: User[] = [];
  const sessions: {
    id: string;
    userId: string;
    tokenHash: string;
    revokedAt: Date | null;
    expiresAt: Date;
  }[] = [];
  const tokens: {
    id: string;
    userId: string;
    type: string;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
  }[] = [];
  let seq = 0;

  const db = {
    user: {
      findUnique: async ({ where }: { where: { email?: string; phone?: string; id?: string } }) =>
        users.find(
          (u) => u.email === where.email || u.phone === where.phone || u.id === where.id,
        ) ?? null,
      findFirst: async ({ where }: { where: { phone?: string } }) =>
        users.find((u) => u.phone === where.phone) ?? null,
      create: async ({ data }: { data: Partial<User> }) => {
        const user = {
          id: `u${++seq}`,
          role: 'CUSTOMER',
          isActive: true,
          emailVerifiedAt: null,
          createdAt: new Date(),
          ...data,
        } as User;
        users.push(user);
        return user;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<User> }) => {
        const user = users.find((u) => u.id === where.id)!;
        Object.assign(user, data);
        return user;
      },
    },
    session: {
      create: async ({ data }: { data: (typeof sessions)[number] }) => {
        const session = { ...data, id: `s${++seq}` };
        sessions.push(session);
        return session;
      },
      update: async ({ where, data }: { where: { id: string }; data: { revokedAt: Date } }) => {
        const s = sessions.find((x) => x.id === where.id)!;
        Object.assign(s, data);
        return s;
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: { userId: string };
        data: { revokedAt: Date };
      }) => {
        for (const s of sessions) if (s.userId === where.userId) Object.assign(s, data);
        return { count: 1 };
      },
    },
    verificationToken: {
      create: async ({ data }: { data: (typeof tokens)[number] }) => {
        const t = { ...data, id: `t${++seq}`, usedAt: null };
        tokens.push(t);
        return t;
      },
      findUnique: async ({ where }: { where: { tokenHash: string } }) =>
        tokens.find((t) => t.tokenHash === where.tokenHash) ?? null,
      update: async ({ where, data }: { where: { id: string }; data: { usedAt: Date } }) => {
        const t = tokens.find((x) => x.id === where.id)!;
        Object.assign(t, data);
        return t;
      },
      updateMany: async () => ({ count: 0 }),
    },
    $transaction: async (ops: Promise<unknown>[]) => Promise.all(ops),
  } as unknown as PrismaClient;

  return { db, users, sessions, tokens };
}

const registerInput = {
  email: 'ada@example.com',
  password: 'Passw0rd!',
  confirmPassword: 'Passw0rd!',
  firstName: 'Ada',
  lastName: 'Lovelace',
  acceptTerms: true as const,
};

describe('auth service', () => {
  it('registers a customer with an argon2id hash', async () => {
    const { db, users } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    const user = await svc.register(registerInput);
    expect(user.role).toBe('CUSTOMER');
    expect(users[0]!.passwordHash!.startsWith('$argon2id$')).toBe(true);
    expect(await argon2.verify(users[0]!.passwordHash!, 'Passw0rd!')).toBe(true);
  });

  it('rejects duplicate emails', async () => {
    const { db } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    await svc.register(registerInput);
    await expect(svc.register(registerInput)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('logs in with valid credentials and rejects bad ones', async () => {
    const { db } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    await svc.register(registerInput);
    const user = await svc.login({ email: 'ada@example.com', password: 'Passw0rd!' });
    expect(user.email).toBe('ada@example.com');
    await expect(
      svc.login({ email: 'ada@example.com', password: 'wrong1x' }),
    ).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(
      svc.login({ email: 'nobody@example.com', password: 'wrong1x' }),
    ).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it('creates sessions storing only the token hash and revokes them on logout', async () => {
    const { db, sessions } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    const user = await svc.register(registerInput);
    const { token } = await svc.createSession(user.id, {});
    expect(sessions[0]!.tokenHash).toBe(hashToken(token));
    expect(sessions[0]!.tokenHash).not.toBe(token);
    await svc.logout(sessions[0]!.id);
    expect(sessions[0]!.revokedAt).toBeInstanceOf(Date);
  });

  it('issues and consumes a password reset token, revoking sessions', async () => {
    const { db, sessions, tokens } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    const user = await svc.register(registerInput);
    await svc.createSession(user.id, {});

    const raw = await svc.requestPasswordReset('ada@example.com');
    expect(raw).toBeTruthy();
    expect(tokens[0]!.tokenHash).toBe(hashToken(raw!));
    expect(tokens[0]!.tokenHash).not.toBe(raw);

    await svc.resetPassword(raw!, 'NewPassw0rd9');
    const { users } = fakeDb(); // shadow unused; check via fresh login below
    void users;
    await expect(
      svc.login({ email: 'ada@example.com', password: 'NewPassw0rd9' }),
    ).resolves.toBeTruthy();
    expect(tokens[0]!.usedAt).toBeInstanceOf(Date);
    expect(sessions[0]!.revokedAt).toBeInstanceOf(Date); // sessions revoked

    // Token is single-use.
    await expect(svc.resetPassword(raw!, 'Another1Pass')).rejects.toMatchObject({
      statusCode: 400,
    });
  });

  it('does not reveal unknown emails on forgot-password', async () => {
    const { db } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    await expect(svc.requestPasswordReset('ghost@example.com')).resolves.toBeNull();
  });

  it('verifies email with a single-use token', async () => {
    const { db, users } = fakeDb();
    const svc = createAuthService({ db, sessionTtlDays: 30 });
    const user = await svc.register(registerInput);
    const raw = await svc.requestEmailVerification(user);
    await svc.verifyEmail(raw);
    expect(users[0]!.emailVerifiedAt).toBeInstanceOf(Date);
    await expect(svc.verifyEmail(raw)).rejects.toBeInstanceOf(HttpError);
  });
});
