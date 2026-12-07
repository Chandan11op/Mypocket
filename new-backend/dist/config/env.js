"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.env = void 0;
exports.loadEnv = loadEnv;
const zod_1 = require("zod");
const dotenv_1 = __importDefault(require("dotenv"));
dotenv_1.default.config();
const envSchema = zod_1.z.object({
    NODE_ENV: zod_1.z.enum(['development', 'test', 'production']).default('development'),
    PORT: zod_1.z.coerce.number().int().positive().default(5000),
    MONGODB_URI: zod_1.z.string().min(1, 'MONGODB_URI is required').default('mongodb://localhost:27017/mypocket'),
    JWT_ACCESS_SECRET: zod_1.z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
    JWT_REFRESH_SECRET: zod_1.z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
    ACCESS_TOKEN_TTL: zod_1.z.string().default('15m'),
    REFRESH_TOKEN_TTL: zod_1.z.string().default('30d'),
    CLIENT_URL: zod_1.z.string().default('http://localhost:5173'),
    ALLOWED_ORIGINS: zod_1.z.string().default('http://localhost:5173'),
    COOKIE_DOMAIN: zod_1.z.string().optional().default(''),
    HEALTH_DETAILS_TOKEN: zod_1.z.string().optional().default(''),
    EMAIL_PROVIDER_API_KEY: zod_1.z.string().optional().default(''),
    EMAIL_FROM: zod_1.z.string().default('noreply@mypocket.local'),
    AI_PROVIDER_API_KEY: zod_1.z.string().optional().default(''),
    AI_MODEL: zod_1.z.string().default('gemini-2.0-flash'),
    LOG_LEVEL: zod_1.z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});
function loadEnv() {
    const raw = { ...process.env };
    if (raw.NODE_ENV === 'test') {
        raw.JWT_ACCESS_SECRET = raw.JWT_ACCESS_SECRET || 'test-access-secret-min-16-chars';
        raw.JWT_REFRESH_SECRET = raw.JWT_REFRESH_SECRET || 'test-refresh-secret-min-16-chars';
        raw.LOG_LEVEL = raw.LOG_LEVEL || 'silent';
    }
    else if (raw.NODE_ENV !== 'production') {
        raw.JWT_ACCESS_SECRET = raw.JWT_ACCESS_SECRET || 'dev-access-secret-change-in-prod';
        raw.JWT_REFRESH_SECRET = raw.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-in-prod';
    }
    const parsed = envSchema.safeParse(raw);
    if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
        throw new Error(`Invalid environment configuration: ${issues}`);
    }
    return parsed.data;
}
exports.env = loadEnv();
//# sourceMappingURL=env.js.map