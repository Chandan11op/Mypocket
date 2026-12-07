import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth';
import { authLimiter } from '../middleware/rateLimit';
import { validateBody } from '../middleware/validate';
import { Session } from '../models/Session';
import { AppError } from '../utils/errors';
import { sendSuccess } from '../utils/response';
import {
  loginUser,
  logoutAllSessions,
  logoutSession,
  registerUser,
  requestPasswordReset,
  resetPassword,
  rotateRefreshToken,
  verifyEmail,
} from '../services/authService';

const router = Router();

const registerSchema = z.object({
  mobile_number: z.string().min(8).max(20),
  username: z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
  email: z.string().email(),
  full_name: z.string().min(1).max(100),
  date_of_birth: z.string().min(4),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  identifier: z.string().min(1),
  password: z.string().min(1),
  device_name: z.string().max(100).optional(),
});

function setAuthCookies(res: Response, accessToken: string, refreshToken: string, csrfToken: string) {
  const isProd = env.NODE_ENV === 'production';
  const cookieOpts = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };

  res.cookie('access_token', accessToken, { ...cookieOpts, maxAge: 15 * 60 * 1000 });
  res.cookie('refresh_token', refreshToken, { ...cookieOpts, maxAge: 30 * 24 * 60 * 60 * 1000 });
  res.cookie('csrf_token', csrfToken, {
    httpOnly: false,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  });
}

function clearAuthCookies(res: Response) {
  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/' });
  res.clearCookie('csrf_token', { path: '/' });
}

router.post('/register', authLimiter, validateBody(registerSchema), async (req: Request, res: Response) => {
  const result = await registerUser(req.body);
  return sendSuccess(res, result, 'Registration successful. Please verify your email.', 201);
});

router.post('/verify-email', validateBody(z.object({ token: z.string().min(1) })), async (req: Request, res: Response) => {
  const user = await verifyEmail(req.body.token);
  return sendSuccess(res, { user }, 'Email verified successfully');
});

router.post('/login', authLimiter, validateBody(loginSchema), async (req: Request, res: Response) => {
  const isDevice = req.headers['x-client-type'] === 'device';
  const result = await loginUser({
    identifier: req.body.identifier,
    password: req.body.password,
    clientType: isDevice ? 'device' : 'web',
    deviceType: isDevice ? 'android' : 'web',
    deviceName: req.body.device_name,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  if (isDevice) {
    return sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
      'Login successful'
    );
  }

  setAuthCookies(res, result.accessToken, result.refreshToken, result.csrfToken);
  return sendSuccess(res, { user: result.user, csrfToken: result.csrfToken }, 'Login successful');
});

router.post('/refresh', async (req: Request, res: Response) => {
  const isDevice = req.headers['x-client-type'] === 'device';
  const rawRefresh = isDevice ? req.body?.refreshToken : req.cookies?.refresh_token;
  if (!rawRefresh) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Refresh token missing');
  }

  const result = await rotateRefreshToken(rawRefresh);
  if (isDevice) {
    return sendSuccess(
      res,
      {
        user: result.user,
        accessToken: result.accessToken,
        refreshToken: result.refreshToken,
      },
      'Token refreshed'
    );
  }

  setAuthCookies(res, result.accessToken, result.refreshToken, result.csrfToken);
  return sendSuccess(res, { user: result.user, csrfToken: result.csrfToken }, 'Token refreshed');
});

router.post('/logout', authenticate, async (req: Request, res: Response) => {
  await logoutSession(req.sessionId, req.cookies?.refresh_token);
  clearAuthCookies(res);
  return sendSuccess(res, null, 'Logged out successfully');
});

router.post('/logout-all', authenticate, async (req: Request, res: Response) => {
  await logoutAllSessions(req.user!._id as never);
  clearAuthCookies(res);
  return sendSuccess(res, null, 'Logged out from all devices');
});

router.get('/me', authenticate, (req: Request, res: Response) => {
  return sendSuccess(res, { user: req.user!.toSafeJSON() }, 'Authenticated user');
});

router.post('/forgot-password', authLimiter, validateBody(z.object({ email: z.string().email() })), async (req: Request, res: Response) => {
  const result = await requestPasswordReset(req.body.email);
  return sendSuccess(res, result, 'If an account with that email exists, a reset link has been sent.');
});

router.post(
  '/reset-password',
  authLimiter,
  validateBody(z.object({ token: z.string().min(1), new_password: z.string().min(8).max(128) })),
  async (req: Request, res: Response) => {
    await resetPassword(req.body.token, req.body.new_password);
    return sendSuccess(res, null, 'Password reset successful');
  }
);

router.get('/sessions', authenticate, async (req: Request, res: Response) => {
  const sessions = await Session.find({ user_id: req.user!._id, revoked_at: null })
    .select('-refresh_token_hash')
    .sort({ last_used_at: -1 })
    .lean();
  return sendSuccess(res, { sessions }, 'Active sessions');
});

router.delete('/sessions/:id', authenticate, async (req: Request, res: Response) => {
  const result = await Session.updateOne(
    { _id: req.params.id, user_id: req.user!._id, revoked_at: null },
    { $set: { revoked_at: new Date() } }
  );
  if (result.matchedCount === 0) {
    throw new AppError(404, 'NOT_FOUND', 'Session not found');
  }
  return sendSuccess(res, null, 'Session revoked');
});

export default router;
