"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.apiLimiter = exports.aiLimiter = exports.authLimiter = void 0;
const express_rate_limit_1 = __importDefault(require("express-rate-limit"));
const env_1 = require("../config/env");
const isTest = env_1.env.NODE_ENV === 'test';
exports.authLimiter = (0, express_rate_limit_1.default)({
    windowMs: 15 * 60 * 1000,
    max: isTest ? 1000 : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many authentication attempts, please try again later',
        code: 'RATE_LIMITED',
        data: null,
        meta: null,
    },
});
exports.aiLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000,
    max: isTest ? 1000 : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'AI rate limit exceeded, please wait a moment',
        code: 'RATE_LIMITED',
        data: null,
        meta: null,
    },
});
exports.apiLimiter = (0, express_rate_limit_1.default)({
    windowMs: 60 * 1000,
    max: isTest ? 5000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many requests, please slow down',
        code: 'RATE_LIMITED',
        data: null,
        meta: null,
    },
});
//# sourceMappingURL=rateLimit.js.map