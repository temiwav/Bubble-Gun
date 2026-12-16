import { Router } from 'express';
import type { HealthStatus, ReadinessStatus } from '@bubblerush/shared';

export type HealthDeps = {
  checkDatabase: () => Promise<boolean>;
  version: string;
};

export function createHealthRouter({ checkDatabase, version }: HealthDeps): Router {
  const router = Router();

  // Liveness: the process is up and serving HTTP. Never touches dependencies.
  router.get('/', (_req, res) => {
    const data: HealthStatus = {
      status: 'ok',
      service: 'bubblerush-api',
      version,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
    res.json({ data });
  });

  // Readiness: dependencies required to serve traffic are reachable.
  router.get('/ready', async (_req, res) => {
    const databaseOk = await checkDatabase();
    const data: ReadinessStatus = {
      status: databaseOk ? 'ok' : 'unavailable',
      checks: { database: databaseOk ? 'ok' : 'unavailable' },
      timestamp: new Date().toISOString(),
    };
    res.status(databaseOk ? 200 : 503).json({ data });
  });

  return router;
}
