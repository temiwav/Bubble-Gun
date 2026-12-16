import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../lib/http-error.js';
import type { ApiError } from '@bubblerush/shared';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(HttpError.notFound(`Route ${req.method} ${req.path} not found`));
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = typeof req.id === 'string' ? req.id : String(req.id ?? '');

  let httpError: HttpError;
  if (err instanceof HttpError) {
    httpError = err;
  } else if (err instanceof SyntaxError && 'body' in err) {
    httpError = HttpError.badRequest('Malformed JSON body');
  } else {
    httpError = new HttpError(500, 'INTERNAL_ERROR', 'An unexpected error occurred');
  }

  if (httpError.statusCode >= 500) {
    req.log?.error({ err }, 'Unhandled error');
  } else {
    req.log?.warn({ code: httpError.code, statusCode: httpError.statusCode }, httpError.message);
  }

  const body: ApiError = {
    error: {
      code: httpError.code,
      message: httpError.message,
      ...(httpError.details !== undefined ? { details: httpError.details } : {}),
      ...(requestId ? { requestId } : {}),
    },
  };
  res.status(httpError.statusCode).json(body);
};
