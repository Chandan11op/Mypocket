"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const pino_http_1 = __importDefault(require("pino-http"));
const env_1 = require("./config/env");
const logger_1 = require("./utils/logger");
const rateLimit_1 = require("./middleware/rateLimit");
const errorHandler_1 = require("./middleware/errorHandler");
const healthRoutes_1 = __importDefault(require("./routes/healthRoutes"));
const authRoutes_1 = __importDefault(require("./routes/authRoutes"));
const profileRoutes_1 = require("./routes/profileRoutes");
const accountRoutes_1 = __importDefault(require("./routes/accountRoutes"));
const transactionRoutes_1 = __importDefault(require("./routes/transactionRoutes"));
const personRoutes_1 = __importDefault(require("./routes/personRoutes"));
const ledgerRoutes_1 = require("./routes/ledgerRoutes");
const aiRoutes_1 = __importDefault(require("./routes/aiRoutes"));
function createApp() {
    const app = (0, express_1.default)();
    app.set('trust proxy', 1);
    app.use((0, helmet_1.default)());
    const allowedOrigins = env_1.env.ALLOWED_ORIGINS.split(',')
        .map((o) => o.trim())
        .filter(Boolean);
    app.use((0, cors_1.default)({
        origin: (origin, callback) => {
            if (!origin || allowedOrigins.includes(origin) || env_1.env.NODE_ENV === 'test') {
                callback(null, true);
            }
            else {
                callback(new Error('Not allowed by CORS'));
            }
        },
        credentials: true,
        allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Client-Type', 'Idempotency-Key'],
    }));
    app.use(express_1.default.json({ limit: '1mb' }));
    app.use((0, cookie_parser_1.default)());
    if (env_1.env.NODE_ENV !== 'test') {
        app.use((0, pino_http_1.default)({ logger: logger_1.logger }));
    }
    app.use(healthRoutes_1.default);
    app.use('/api/v1', rateLimit_1.apiLimiter);
    app.use('/api/v1/auth', authRoutes_1.default);
    app.use('/api/v1/profile', profileRoutes_1.profileRouter);
    app.use('/api/v1/settings', profileRoutes_1.settingsRouter);
    app.use('/api/v1/accounts', accountRoutes_1.default);
    app.use('/api/v1/transactions', transactionRoutes_1.default);
    app.use('/api/v1/persons', personRoutes_1.default);
    app.use('/api/v1/ledger', ledgerRoutes_1.ledgerRouter);
    app.use('/api/v1/reports', ledgerRoutes_1.reportsRouter);
    app.use('/api/v1/ai', aiRoutes_1.default);
    app.use(errorHandler_1.notFoundHandler);
    app.use(errorHandler_1.errorHandler);
    return app;
}
//# sourceMappingURL=app.js.map