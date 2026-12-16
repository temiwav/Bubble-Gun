import { createHash, randomBytes, randomInt } from 'node:crypto';

/** Opaque bearer token for sessions/verification links. Raw value goes to the client;
 * only the SHA-256 hash is persisted. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Cuid-like unique id for storage keys etc. when Prisma cuid is not needed. */
export function randomKey(prefix: string): string {
  return `${prefix}_${randomBytes(12).toString('hex')}`;
}

export function randomSuffix(): string {
  return randomInt(0, 0xffff).toString(16).padStart(4, '0');
}
