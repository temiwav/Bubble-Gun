import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { checkDatabase, prisma } from './lib/prisma.js';
import type { Express } from 'express';

/**
 * Builds the app with the standard production wiring (env-derived config, real
 * Prisma client). Shared by the long-lived server entry (server.ts) and the
 * Vercel function entry (serverless.ts) so both serve identical behaviour.
 */
export function createDefaultApp(): Express {
  return createApp({
    logger,
    // The deployed frontend origin (WEB_BASE_URL) is always trusted, plus the
    // explicit CORS_ORIGINS allow-list. Loopback dev ports are allowed outside
    // production so Vite's automatic port fallback can't break local auth.
    corsOrigins: [...new Set([...env.CORS_ORIGINS, env.WEB_BASE_URL])],
    allowDevLoopbackOrigins: env.NODE_ENV !== 'production',
    checkDatabase,
    version: process.env.npm_package_version ?? '0.1.0',
    db: prisma,
  });
}
