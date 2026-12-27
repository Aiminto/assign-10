import { z } from 'zod';

/**
 * Environment-driven configuration, validated at boot (AGENTS.md §3).
 * Secrets never appear in code or logs — only in the environment.
 */
const boolish = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  MONGODB_URI: z.string().min(1).optional(),
  SESSION_SECRET: z.string().min(16).default('dev-only-session-secret-change-me'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(14),
  COOKIE_SECURE: boolish,
  RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(60),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(60_000),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().min(1).default(10),
  LOGIN_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).default(900_000),
  LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
});

export interface RateLimitConfig {
  max: number;
  windowMs: number;
}

export interface Config {
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  mongodbUri: string | undefined;
  sessionSecret: string;
  sessionTtlMs: number;
  cookieSecure: boolean;
  rateLimit: RateLimitConfig;
  loginRateLimit: RateLimitConfig;
  logLevel: z.infer<typeof envSchema>['LOG_LEVEL'];
}

export class ConfigError extends Error {}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new ConfigError(`Invalid configuration — ${issues}`);
  }
  const data = parsed.data;
  if (data.NODE_ENV === 'production' && data.SESSION_SECRET.startsWith('dev-only')) {
    throw new ConfigError('SESSION_SECRET must be set explicitly in production');
  }
  if (data.NODE_ENV === 'production' && !data.MONGODB_URI) {
    throw new ConfigError('MONGODB_URI must be set in production');
  }
  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    mongodbUri: data.MONGODB_URI,
    sessionSecret: data.SESSION_SECRET,
    sessionTtlMs: data.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    cookieSecure: data.COOKIE_SECURE,
    rateLimit: { max: data.RATE_LIMIT_MAX, windowMs: data.RATE_LIMIT_WINDOW_MS },
    loginRateLimit: {
      max: data.LOGIN_RATE_LIMIT_MAX,
      windowMs: data.LOGIN_RATE_LIMIT_WINDOW_MS,
    },
    logLevel: data.LOG_LEVEL,
  };
}
