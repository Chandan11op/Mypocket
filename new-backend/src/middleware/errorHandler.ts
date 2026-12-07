import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export function notFoundHandler(req: Request, res: Response) {
  return res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    code: 'NOT_FOUND',
    data: null,
    meta: null,
  });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      errors: err.errors,
      data: null,
      meta: null,
    });
  }

  if (err instanceof ZodError) {
    return res.status(422).json({
      success: false,
      message: 'Validation failed',
      code: 'VALIDATION_ERROR',
      errors: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      data: null,
      meta: null,
    });
  }

  // Mongoose duplicate key error
  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: number }).code === 11000) {
    return res.status(409).json({
      success: false,
      message: 'Resource already exists',
      code: 'CONFLICT',
      data: null,
      meta: null,
    });
  }

  // Malformed JSON
  if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
    return res.status(400).json({
      success: false,
      message: 'Malformed JSON body',
      code: 'BAD_REQUEST',
      data: null,
      meta: null,
    });
  }

  logger.error({ err, path: req.originalUrl, method: req.method }, 'Unhandled error');
  return res.status(500).json({
    success: false,
    message: 'Internal server error',
    code: 'INTERNAL',
    data: null,
    meta: null,
  });
}
