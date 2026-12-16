import type { RequestHandler } from 'express';
import type { ZodTypeAny, z } from 'zod';
import { HttpError } from '../lib/http-error.js';

type Schemas = {
  body?: ZodTypeAny;
  query?: ZodTypeAny;
  params?: ZodTypeAny;
};

export type Validated<S extends Schemas> = {
  body: S['body'] extends ZodTypeAny ? z.infer<S['body']> : unknown;
  query: S['query'] extends ZodTypeAny ? z.infer<S['query']> : unknown;
  params: S['params'] extends ZodTypeAny ? z.infer<S['params']> : unknown;
};

/**
 * Validates request parts with Zod. Parsed values are stored on `res.locals.validated`
 * (Express 4 `req.query` is a getter, so it is not reassigned).
 */
export function validate<S extends Schemas>(schemas: S): RequestHandler {
  return (req, res, next) => {
    const issues: { location: string; path: string; message: string }[] = [];
    const validated: Record<string, unknown> = {};

    for (const location of ['body', 'query', 'params'] as const) {
      const schema = schemas[location];
      if (!schema) continue;
      const result = schema.safeParse(req[location]);
      if (result.success) {
        validated[location] = result.data;
      } else {
        for (const issue of result.error.issues) {
          issues.push({ location, path: issue.path.join('.'), message: issue.message });
        }
      }
    }

    if (issues.length > 0) {
      next(new HttpError(400, 'VALIDATION_ERROR', 'Request validation failed', issues));
      return;
    }

    res.locals.validated = validated as Validated<S>;
    next();
  };
}
