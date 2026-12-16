import argon2 from 'argon2';
import type { PrismaClient, User } from '@prisma/client';

type VerificationTokenType = 'EMAIL_VERIFY' | 'PASSWORD_RESET';
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '@bubblerush/shared';
import { HttpError } from '../../lib/http-error.js';
import { generateToken, hashToken } from '../../lib/tokens.js';

export type AuthServiceDeps = {
  db: PrismaClient;
  sessionTtlDays: number;
  /** Called when a verification/reset token is issued (send email, log, etc.). */
  onTokenIssued?: (user: User, type: VerificationTokenType, rawToken: string) => void;
};

/** Argon2id hashing parameters (OWASP-recommended baseline). */
const ARGON2_OPTIONS = {
  type: argon2.argon2id as 0 | 1 | 2,
  memoryCost: 19_456,
  timeCost: 2,
  parallelism: 1,
};

async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

const DUMMY_HASH_PROMISE = hashPassword('dummy-password');

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export function publicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    customerType: user.customerType,
    businessName: user.businessName,
    emailVerified: user.emailVerifiedAt !== null,
    createdAt: user.createdAt,
  };
}

export function createAuthService({ db, sessionTtlDays, onTokenIssued }: AuthServiceDeps) {
  async function register(input: RegisterInput): Promise<User> {
    const existing = await db.user.findUnique({ where: { email: input.email } });
    if (existing) throw HttpError.conflict('An account with this email already exists');
    if (input.phone) {
      const phoneTaken = await db.user.findUnique({ where: { phone: input.phone } });
      if (phoneTaken) throw HttpError.conflict('An account with this phone number already exists');
    }
    const passwordHash = await hashPassword(input.password);
    return db.user.create({
      data: {
        email: input.email,
        phone: input.phone,
        firstName: input.firstName,
        lastName: input.lastName,
        passwordHash,
        wishlist: { create: {} },
      },
    });
  }

  async function login(input: LoginInput): Promise<User> {
    const user = await db.user.findUnique({ where: { email: input.email } });
    const hash = user?.passwordHash ?? (await DUMMY_HASH_PROMISE);
    const valid = await argon2.verify(hash, input.password).catch(() => false);
    if (!user || !valid) {
      throw HttpError.unauthorized('Invalid email or password');
    }
    if (!user.isActive) {
      throw HttpError.forbidden('This account has been deactivated');
    }
    await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return user;
  }

  async function createSession(
    userId: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = generateToken();
    const expiresAt = new Date(Date.now() + sessionTtlDays * 24 * 60 * 60 * 1000);
    await db.session.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    });
    return { token, expiresAt };
  }

  async function logout(sessionId: string): Promise<void> {
    await db.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
  }

  async function updateProfile(userId: string, input: UpdateProfileInput): Promise<User> {
    if (input.phone) {
      const taken = await db.user.findFirst({ where: { phone: input.phone, NOT: { id: userId } } });
      if (taken) throw HttpError.conflict('This phone number is already in use');
    }
    return db.user.update({
      where: { id: userId },
      data: {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone === null ? null : input.phone,
        businessName: input.businessName === null ? null : input.businessName,
      },
    });
  }

  async function changePassword(user: User, input: ChangePasswordInput): Promise<void> {
    const valid = await argon2.verify(user.passwordHash, input.currentPassword).catch(() => false);
    if (!valid) throw HttpError.unauthorized('Current password is incorrect');
    const passwordHash = await hashPassword(input.newPassword);
    await db.$transaction([
      db.user.update({ where: { id: user.id }, data: { passwordHash } }),
      db.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  async function issueVerificationToken(user: User, type: VerificationTokenType): Promise<string> {
    const raw = generateToken();
    const ttl = type === 'PASSWORD_RESET' ? PASSWORD_RESET_TTL_MS : EMAIL_VERIFY_TTL_MS;
    await db.$transaction([
      db.verificationToken.updateMany({
        where: { userId: user.id, type, usedAt: null },
        data: { usedAt: new Date() },
      }),
      db.verificationToken.create({
        data: {
          userId: user.id,
          type,
          tokenHash: hashToken(raw),
          expiresAt: new Date(Date.now() + ttl),
        },
      }),
    ]);
    onTokenIssued?.(user, type, raw);
    return raw;
  }

  /** Always resolves; never reveals whether the email exists. */
  async function requestPasswordReset(email: string): Promise<string | null> {
    const user = await db.user.findUnique({ where: { email } });
    if (!user || !user.isActive) return null;
    return issueVerificationToken(user, 'PASSWORD_RESET');
  }

  async function resetPassword(token: string, newPassword: string): Promise<void> {
    const record = await db.verificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (
      !record ||
      record.type !== 'PASSWORD_RESET' ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw HttpError.badRequest('This reset link is invalid or has expired');
    }
    const passwordHash = await hashPassword(newPassword);
    await db.$transaction([
      db.user.update({ where: { id: record.userId }, data: { passwordHash } }),
      db.verificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
      db.session.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  async function requestEmailVerification(user: User): Promise<string> {
    if (user.emailVerifiedAt) throw HttpError.badRequest('Email is already verified');
    return issueVerificationToken(user, 'EMAIL_VERIFY');
  }

  async function verifyEmail(token: string): Promise<void> {
    const record = await db.verificationToken.findUnique({
      where: { tokenHash: hashToken(token) },
    });
    if (
      !record ||
      record.type !== 'EMAIL_VERIFY' ||
      record.usedAt ||
      record.expiresAt <= new Date()
    ) {
      throw HttpError.badRequest('This verification link is invalid or has expired');
    }
    await db.$transaction([
      db.user.update({ where: { id: record.userId }, data: { emailVerifiedAt: new Date() } }),
      db.verificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    ]);
  }

  return {
    register,
    login,
    createSession,
    logout,
    updateProfile,
    changePassword,
    requestPasswordReset,
    resetPassword,
    requestEmailVerification,
    verifyEmail,
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
