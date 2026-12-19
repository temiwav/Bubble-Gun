import { describe, expect, it } from 'vitest';
import { decryptSecret, encryptSecret } from './secrets.js';

const MASTER = 'test-master-key-not-a-real-secret';

describe('secrets encryption', () => {
  it('round-trips a secret through encrypt/decrypt', () => {
    const enc = encryptSecret('resend-api-key-123', MASTER);
    expect(enc.ciphertext).not.toContain('resend-api-key-123');
    expect(decryptSecret(enc, MASTER)).toBe('resend-api-key-123');
  });

  it('produces unique ciphertext per encryption (random IV)', () => {
    const a = encryptSecret('same-plaintext', MASTER);
    const b = encryptSecret('same-plaintext', MASTER);
    expect(a.ciphertext).not.toBe(b.ciphertext);
    expect(a.iv).not.toBe(b.iv);
    expect(decryptSecret(a, MASTER)).toBe('same-plaintext');
    expect(decryptSecret(b, MASTER)).toBe('same-plaintext');
  });

  it('rejects decryption with the wrong master key', () => {
    const enc = encryptSecret('topsecret', MASTER);
    expect(() => decryptSecret(enc, 'other-master')).toThrow();
  });

  it('rejects tampered ciphertext (GCM auth tag)', () => {
    const enc = encryptSecret('topsecret', MASTER);
    const tampered = {
      ...enc,
      ciphertext: Buffer.from('forged-data-here').toString('base64'),
    };
    expect(() => decryptSecret(tampered, MASTER)).toThrow();
  });
});
