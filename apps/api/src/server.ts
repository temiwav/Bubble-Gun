import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { checkDatabase, prisma } from './lib/prisma.js';

const version = process.env.npm_package_version ?? '0.1.0';

const app = createApp({
  logger,
  // The deployed frontend origin (WEB_BASE_URL) is always trusted, plus the
  // explicit CORS_ORIGINS allow-list. Loopback dev ports are allowed outside
  // production so Vite's automatic port fallback can't break local auth.
  corsOrigins: [...new Set([...env.CORS_ORIGINS, env.WEB_BASE_URL])],
  allowDevLoopbackOrigins: env.NODE_ENV !== 'production',
  checkDatabase,
  version,
  db: prisma,
});

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT, env: env.NODE_ENV }, 'BubbleRush API listening');
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down');
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection');
});
