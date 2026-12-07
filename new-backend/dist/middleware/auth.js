"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.authenticate = authenticate;
exports.requireVerifiedEmail = requireVerifiedEmail;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const env_1 = require("../config/env");
const errors_1 = require("../utils/errors");
const User_1 = require("../models/User");
async function authenticate(req, _res, next) {
    try {
        let token;
        let isCookieAuth = false;
        const authHeader = req.headers.authorization;
        if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.slice(7).trim();
        }
        else if (req.cookies?.access_token) {
            token = req.cookies.access_token;
            isCookieAuth = true;
        }
        if (!token) {
            return next(new errors_1.AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
        }
        let payload;
        try {
            payload = jsonwebtoken_1.default.verify(token, env_1.env.JWT_ACCESS_SECRET);
        }
        catch (err) {
            if (err instanceof jsonwebtoken_1.default.TokenExpiredError) {
                return next(new errors_1.AppError(401, 'TOKEN_EXPIRED', 'Access token expired'));
            }
            return next(new errors_1.AppError(401, 'UNAUTHENTICATED', 'Invalid access token'));
        }
        // CSRF protection for cookie-based mutating requests
        if (isCookieAuth && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
            const csrfCookie = req.cookies?.csrf_token;
            const csrfHeader = req.headers['x-csrf-token'];
            if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
                return next(new errors_1.AppError(403, 'CSRF_FAILED', 'Invalid or missing CSRF token'));
            }
        }
        const user = await User_1.User.findById(payload.sub);
        if (!user || user.status !== 'active') {
            return next(new errors_1.AppError(401, 'UNAUTHENTICATED', 'User not found or inactive'));
        }
        if (user.token_version !== payload.tv) {
            return next(new errors_1.AppError(401, 'UNAUTHENTICATED', 'Session invalidated'));
        }
        req.user = user;
        req.sessionId = payload.sid;
        req.clientType = payload.client;
        next();
    }
    catch (err) {
        next(err);
    }
}
function requireVerifiedEmail(req, _res, next) {
    if (!req.user) {
        return next(new errors_1.AppError(401, 'UNAUTHENTICATED', 'Authentication required'));
    }
    if (!req.user.email_verified_at) {
        return next(new errors_1.AppError(403, 'FORBIDDEN', 'Email verification required before performing financial writes'));
    }
    next();
}
//# sourceMappingURL=auth.js.map