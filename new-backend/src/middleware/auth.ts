import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/errors';
import { User, IUser } from '../models/User';

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  tv: number;
  client: 'web' | 'device';
}

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      sessionId?: string;
      clientType?: 'web' | 'device';
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    let token: string | undefined;
    let isCookieAuth = false;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.slice(7).trim();
    } else if (req.cookies?.access_token) {
      token = req.cookies.access_token;
      isCookieAuth = true;
    }

    if (!token) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
    }

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch (err) {
      if (err instanceof jwt.TokenExpiredError) {
        return next(new AppError(401, 'TOKEN_EXPIRED', 'Access token expired'));
      }
      return next(new AppError(401, 'UNAUTHENTICATED', 'Invalid access token'));
    }

    // CSRF protection for cookie-based mutating requests
    if (isCookieAuth && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const csrfCookie = req.cookies?.csrf_token;
      const csrfHeader = req.headers['x-csrf-token'];
      if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
        return next(new AppError(403, 'CSRF_FAILED', 'Invalid or missing CSRF token'));
      }
    }

    const user = await User.findById(payload.sub);
    if (!user || user.status !== 'active') {
      return next(new AppError(401, 'UNAUTHENTICATED', 'User not found or inactive'));
    }

    if (user.token_version !== payload.tv) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Session invalidated'));
    }

    req.user = user;
    req.sessionId = payload.sid;
    req.clientType = payload.client;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireVerifiedEmail(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) {
    return next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
  }
  if (!req.user.email_verified_at) {
    return next(new AppError(403, 'FORBIDDEN', 'Email verification required before performing financial writes'));
  }
  next();
}
