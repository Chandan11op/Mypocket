import { Response } from 'express';

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  message = 'OK',
  statusCode = 200,
  meta: PaginationMeta | Record<string, unknown> | null = null
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta,
  });
}
