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
  // Comma-separated bare origins (ADR-014 §2/§4); parsed and validated below.
  WEB_ORIGINS: z.string().optional(),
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
  /** Origins allowed to call the API cross-origin (CORS, ADR-014). */
  webOrigins: string[];
}

export class ConfigError extends Error {}

/** Local storefront ports — either app may take :3000 during development. */
const DEV_WEB_ORIGINS = ['http://localhost:3000', 'http://localhost:3001'];

/**
 * Parses the `WEB_ORIGINS` allow-list (ADR-014 §2/§4): comma-separated bare
 * origins like `https://app.example.com`. Unset falls back to the local dev
 * ports; production must name its origins explicitly — a cross-origin deploy
 * booting without them would fail every browser call at runtime, so we fail
 * at boot instead (AGENTS §3: config validated at boot).
 */
function parseWebOrigins(raw: string | undefined, nodeEnv: string): string[] {
  if (raw === undefined) {
    if (nodeEnv === 'production') {
      throw new ConfigError(
        'WEB_ORIGINS must be set in production (ADR-014: the storefront is a separate deployment)',
      );
    }
    return DEV_WEB_ORIGINS;
  }

  const entries = raw
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  for (const entry of entries) {
    let url: URL;
    try {
      url = new URL(entry);
    } catch {
      throw new ConfigError(`WEB_ORIGINS entry is not a valid origin: ${entry}`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new ConfigError(`WEB_ORIGINS entry must use http(s): ${entry}`);
    }
    if (url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
      throw new ConfigError(
        `WEB_ORIGINS entries must be bare origins (scheme://host[:port]): ${entry}`,
      );
    }
  }

  if (nodeEnv === 'production' && entries.length === 0) {
    throw new ConfigError('WEB_ORIGINS must list at least one origin in production');
  }
  // Normalize to `url.origin` so a configured trailing slash still matches
  // the exact `Origin` header browsers send.
  return entries.map((entry) => new URL(entry).origin);
}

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
  if (data.NODE_ENV === 'production' && !data.COOKIE_SECURE) {
    throw new ConfigError(
      'COOKIE_SECURE must be true in production (api.md §1.1: Secure cookies over HTTPS)',
    );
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
    webOrigins: parseWebOrigins(data.WEB_ORIGINS, data.NODE_ENV),
  };
}
