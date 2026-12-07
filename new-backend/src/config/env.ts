import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required').default('mongodb://localhost:27017/mypocket'),
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL: z.string().default('30d'),
  CLIENT_URL: z.string().default('http://localhost:5173'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:5173'),
  COOKIE_DOMAIN: z.string().optional().default(''),
  HEALTH_DETAILS_TOKEN: z.string().optional().default(''),
  EMAIL_PROVIDER_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().default('noreply@mypocket.local'),
  AI_PROVIDER_API_KEY: z.string().optional().default(''),
  AI_MODEL: z.string().default('gemini-2.0-flash'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type Env = z.infer<typeof envSchema>;

export function loadEnv(): Env {
  const raw = { ...process.env };
  if (raw.NODE_ENV === 'test') {
    raw.JWT_ACCESS_SECRET = raw.JWT_ACCESS_SECRET || 'test-access-secret-min-16-chars';
    raw.JWT_REFRESH_SECRET = raw.JWT_REFRESH_SECRET || 'test-refresh-secret-min-16-chars';
    raw.LOG_LEVEL = raw.LOG_LEVEL || 'silent';
  } else if (raw.NODE_ENV !== 'production') {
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

export const env = loadEnv();
