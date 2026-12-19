import type { IncomingMessage, ServerResponse } from 'node:http';
import { createDefaultApp } from './default-app.js';
import { drainPendingTasks } from './lib/tasks.js';

/**
 * Vercel Functions entry point. The Express app instance is created once at
 * module scope and reused across warm invocations — the PrismaClient singleton
 * in lib/prisma.ts does the same for the pooled Supabase connection.
 */
const app = createDefaultApp();

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  app(req, res);
  // Let Express finish writing the response, then drain fire-and-forget work
  // (verification/reset emails) — the runtime freezes once we return.
  await new Promise<void>((resolve) => res.once('finish', resolve));
  await drainPendingTasks();
}
