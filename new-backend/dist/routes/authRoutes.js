"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const env_1 = require("../config/env");
const auth_1 = require("../middleware/auth");
const rateLimit_1 = require("../middleware/rateLimit");
const validate_1 = require("../middleware/validate");
const Session_1 = require("../models/Session");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const authService_1 = require("../services/authService");
const router = (0, express_1.Router)();
const registerSchema = zod_1.z.object({
    mobile_number: zod_1.z.string().min(8).max(20),
    username: zod_1.z.string().min(3).max(30).regex(/^[a-zA-Z0-9_]+$/),
    email: zod_1.z.string().email(),
    full_name: zod_1.z.string().min(1).max(100),
    date_of_birth: zod_1.z.string().min(4),
    password: zod_1.z.string().min(8).max(128),
});
const loginSchema = zod_1.z.object({
    identifier: zod_1.z.string().min(1),
    password: zod_1.z.string().min(1),
    device_name: zod_1.z.string().max(100).optional(),
});
function setAuthCookies(res, accessToken, refreshToken, csrfToken) {
    const isProd = env_1.env.NODE_ENV === 'production';
    const cookieOpts = {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        ...(env_1.env.COOKIE_DOMAIN ? { domain: env_1.env.COOKIE_DOMAIN } : {}),
    };
    res.cookie('access_token', accessToken, { ...cookieOpts, maxAge: 15 * 60 * 1000 });
    res.cookie('refresh_token', refreshToken, { ...cookieOpts, maxAge: 30 * 24 * 60 * 60 * 1000 });
    res.cookie('csrf_token', csrfToken, {
        httpOnly: false,
        secure: isProd,
        sameSite: 'lax',
        path: '/',
        ...(env_1.env.COOKIE_DOMAIN ? { domain: env_1.env.COOKIE_DOMAIN } : {}),
    });
}
function clearAuthCookies(res) {
    res.clearCookie('access_token', { path: '/' });
    res.clearCookie('refresh_token', { path: '/' });
    res.clearCookie('csrf_token', { path: '/' });
}
router.post('/register', rateLimit_1.authLimiter, (0, validate_1.validateBody)(registerSchema), async (req, res) => {
    const result = await (0, authService_1.registerUser)(req.body);
    return (0, response_1.sendSuccess)(res, result, 'Registration successful. Please verify your email.', 201);
});
router.post('/verify-email', (0, validate_1.validateBody)(zod_1.z.object({ token: zod_1.z.string().min(1) })), async (req, res) => {
    const user = await (0, authService_1.verifyEmail)(req.body.token);
    return (0, response_1.sendSuccess)(res, { user }, 'Email verified successfully');
});
router.post('/login', rateLimit_1.authLimiter, (0, validate_1.validateBody)(loginSchema), async (req, res) => {
    const isDevice = req.headers['x-client-type'] === 'device';
    const result = await (0, authService_1.loginUser)({
        identifier: req.body.identifier,
        password: req.body.password,
        clientType: isDevice ? 'device' : 'web',
        deviceType: isDevice ? 'android' : 'web',
        deviceName: req.body.device_name,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
    });
    if (isDevice) {
        return (0, response_1.sendSuccess)(res, {
            user: result.user,
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
        }, 'Login successful');
    }
    setAuthCookies(res, result.accessToken, result.refreshToken, result.csrfToken);
    return (0, response_1.sendSuccess)(res, { user: result.user, csrfToken: result.csrfToken }, 'Login successful');
});
router.post('/refresh', async (req, res) => {
    const isDevice = req.headers['x-client-type'] === 'device';
    const rawRefresh = isDevice ? req.body?.refreshToken : req.cookies?.refresh_token;
    if (!rawRefresh) {
        throw new errors_1.AppError(401, 'UNAUTHENTICATED', 'Refresh token missing');
    }
    const result = await (0, authService_1.rotateRefreshToken)(rawRefresh);
    if (isDevice) {
        return (0, response_1.sendSuccess)(res, {
            user: result.user,
            accessToken: result.accessToken,
            refreshToken: result.refreshToken,
        }, 'Token refreshed');
    }
    setAuthCookies(res, result.accessToken, result.refreshToken, result.csrfToken);
    return (0, response_1.sendSuccess)(res, { user: result.user, csrfToken: result.csrfToken }, 'Token refreshed');
});
router.post('/logout', auth_1.authenticate, async (req, res) => {
    await (0, authService_1.logoutSession)(req.sessionId, req.cookies?.refresh_token);
    clearAuthCookies(res);
    return (0, response_1.sendSuccess)(res, null, 'Logged out successfully');
});
router.post('/logout-all', auth_1.authenticate, async (req, res) => {
    await (0, authService_1.logoutAllSessions)(req.user._id);
    clearAuthCookies(res);
    return (0, response_1.sendSuccess)(res, null, 'Logged out from all devices');
});
router.get('/me', auth_1.authenticate, (req, res) => {
    return (0, response_1.sendSuccess)(res, { user: req.user.toSafeJSON() }, 'Authenticated user');
});
router.post('/forgot-password', rateLimit_1.authLimiter, (0, validate_1.validateBody)(zod_1.z.object({ email: zod_1.z.string().email() })), async (req, res) => {
    const result = await (0, authService_1.requestPasswordReset)(req.body.email);
    return (0, response_1.sendSuccess)(res, result, 'If an account with that email exists, a reset link has been sent.');
});
router.post('/reset-password', rateLimit_1.authLimiter, (0, validate_1.validateBody)(zod_1.z.object({ token: zod_1.z.string().min(1), new_password: zod_1.z.string().min(8).max(128) })), async (req, res) => {
    await (0, authService_1.resetPassword)(req.body.token, req.body.new_password);
    return (0, response_1.sendSuccess)(res, null, 'Password reset successful');
});
router.get('/sessions', auth_1.authenticate, async (req, res) => {
    const sessions = await Session_1.Session.find({ user_id: req.user._id, revoked_at: null })
        .select('-refresh_token_hash')
        .sort({ last_used_at: -1 })
        .lean();
    return (0, response_1.sendSuccess)(res, { sessions }, 'Active sessions');
});
router.delete('/sessions/:id', auth_1.authenticate, async (req, res) => {
    const result = await Session_1.Session.updateOne({ _id: req.params.id, user_id: req.user._id, revoked_at: null }, { $set: { revoked_at: new Date() } });
    if (result.matchedCount === 0) {
        throw new errors_1.AppError(404, 'NOT_FOUND', 'Session not found');
    }
    return (0, response_1.sendSuccess)(res, null, 'Session revoked');
});
exports.default = router;
//# sourceMappingURL=authRoutes.js.map