import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import { API_PREFIX } from '@bubblerush/shared';
import { errorHandler, notFoundHandler } from './middleware/error-handler.js';
import { createHealthRouter } from './modules/health/health.routes.js';

export type AppDeps = {
  logger: Logger;
  corsOrigins: string[];
  checkDatabase: () => Promise<boolean>;
  version: string;
};

export function createApp(deps: AppDeps): Express {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    pinoHttp({
      logger: deps.logger,
      genReqId: (req, res) => {
        const incoming = req.headers['x-request-id'];
        const id = typeof incoming === 'string' && incoming.length <= 128 ? incoming : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: deps.corsOrigins, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  app.use(
    `${API_PREFIX}/health`,
    createHealthRouter({ checkDatabase: deps.checkDatabase, version: deps.version }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
