import { describe, expect, it } from 'vitest';
import { loadEnv } from './env.js';

describe('loadEnv', () => {
  it('applies defaults and splits CORS origins', () => {
    const env = loadEnv({
      DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
      CORS_ORIGINS: 'http://a.test, http://b.test',
    });
    expect(env.PORT).toBe(4000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGINS).toEqual(['http://a.test', 'http://b.test']);
  });

  it('fails fast when DATABASE_URL is missing', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/);
  });

  const prodBase = {
    NODE_ENV: 'production',
    DATABASE_URL: 'postgresql://u:p@db.example.com:5432/db',
    SECRETS_ENCRYPTION_KEY: 'prod-random-key-0123456789abcdef',
    CORS_ORIGINS: 'https://app.bubblerush.ng',
    WEB_BASE_URL: 'https://app.bubblerush.ng',
    API_PUBLIC_URL: 'https://api.bubblerush.ng',
  };

  it('rejects the dev secrets key in production', () => {
    expect(() =>
      loadEnv({ ...prodBase, SECRETS_ENCRYPTION_KEY: 'dev-insecure-secrets-key-change-me' }),
    ).toThrow(/SECRETS_ENCRYPTION_KEY/);
  });

  it('rejects localhost origins in production', () => {
    expect(() => loadEnv({ ...prodBase, CORS_ORIGINS: 'http://localhost:5173' })).toThrow(
      /CORS_ORIGINS/,
    );
    expect(() => loadEnv({ ...prodBase, WEB_BASE_URL: 'http://localhost:5173' })).toThrow(
      /WEB_BASE_URL/,
    );
    expect(() => loadEnv({ ...prodBase, API_PUBLIC_URL: 'http://127.0.0.1:4000' })).toThrow(
      /API_PUBLIC_URL/,
    );
  });

  it('rejects EXPOSE_DEV_TOKENS in production', () => {
    expect(() => loadEnv({ ...prodBase, EXPOSE_DEV_TOKENS: 'true' })).toThrow(/EXPOSE_DEV_TOKENS/);
  });

  it('accepts a valid production configuration', () => {
    const env = loadEnv(prodBase);
    expect(env.NODE_ENV).toBe('production');
    expect(env.CORS_ORIGINS).toEqual(['https://app.bubblerush.ng']);
  });
});
