import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

/**
 * AES-256-GCM encryption for integration secrets stored in the database.
 * The 32-byte key is derived from SECRETS_ENCRYPTION_KEY via SHA-256, so any
 * sufficiently random string works. Plaintext is never persisted or returned
 * through the API — only ciphertext/iv/authTag are stored.
 */

function deriveKey(master: string): Buffer {
  return createHash('sha256').update(master, 'utf8').digest();
}

export function encryptSecret(plaintext: string, master: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', deriveKey(master), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptSecret(
  stored: { ciphertext: string; iv: string; authTag: string },
  master: string,
): string {
  const decipher = createDecipheriv(
    'aes-256-gcm',
    deriveKey(master),
    Buffer.from(stored.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(stored.authTag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(stored.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
