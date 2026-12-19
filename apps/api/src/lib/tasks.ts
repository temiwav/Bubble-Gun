/**
 * Tracks fire-and-forget async work (e.g. transactional emails kicked off
 * during a request) so serverless handlers can drain it before returning —
 * Vercel freezes the runtime once the response finishes and would otherwise
 * kill in-flight work. No-ops carry negligible cost on long-lived servers.
 */
const pending = new Set<Promise<unknown>>();

export function trackTask(task: Promise<unknown>): void {
  const tracked = task.finally(() => pending.delete(tracked));
  pending.add(tracked);
  // Callers attach their own logging catch; keep an empty one here so a
  // rejected task never surfaces as an unhandledRejection from the tracker.
  tracked.catch(() => undefined);
}

export async function drainPendingTasks(): Promise<void> {
  await Promise.allSettled([...pending]);
}
