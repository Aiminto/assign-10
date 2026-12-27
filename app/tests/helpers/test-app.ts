import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';

import { MongoMemoryReplSet } from 'mongodb-memory-server';

import { buildApp } from '../../src/http/app';
import { loadConfig, type Config } from '../../src/shared/config';
import { connectDb, disconnectDb } from '../../src/shared/db';
import { createLogger } from '../../src/shared/logger';
import { hashPassword } from '../../src/shared/password';
import { newId } from '../../src/shared/ids';
import { runMigrations } from '../../src/shared/migrate';
import { User } from '../../src/modules/auth/auth.model';
import { seedCatalog } from '../../src/modules/catalog';

/** Response shape expected by the test suites (Fastify inject compatible). */
export interface TestResponse {
  statusCode: number;
  headers: Record<string, string>;
  cookies: Array<{ name: string; value: string }>;
  /**
   * Mirrors Fastify's `json(): any` so the existing suites read responses
   * without casts. Explicit generics (`json<T>()`) stay available.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  json: <T = any>() => T;
}

export interface InjectOptions {
  method?: string;
  url: string;
  payload?: unknown;
  headers?: Record<string, string>;
  cookies?: Record<string, string>;
  query?: Record<string, string>;
}

/**
 * Minimal app surface used by the tests: `inject()` speaks plain HTTP against
 * an ephemeral listener (ADR-013 replaced Fastify's in-process injection).
 */
export interface TestApp {
  inject: (options: InjectOptions) => Promise<TestResponse>;
}

/** Handed to `seedUser`; kept as a parameter for call-site compatibility. */
export interface TestDb {
  readonly uri: string;
}

export interface TestContext {
  app: TestApp;
  db: TestDb;
  config: Config;
  close: () => Promise<void>;
}

const parseSetCookie = (setCookie: string): { name: string; value: string } => {
  const pair = setCookie.split(';')[0] ?? '';
  const separator = pair.indexOf('=');
  if (separator < 0) return { name: pair.trim(), value: '' };
  return {
    name: pair.slice(0, separator).trim(),
    value: pair.slice(separator + 1).trim(),
  };
};

/**
 * Builds the app over a single-node in-memory MongoDB **replica set**
 * (docs/testing.md §7, ADR-013: catalog writes use transactions, which a
 * standalone mongod does not support). Mirrors production boot: connect →
 * schema baseline (indexes) → idempotent catalog seed → listen.
 */
export async function createTestApp(
  env: Record<string, string> = {},
): Promise<TestContext> {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const uri = replSet.getUri('shop_test');
  await connectDb(uri);

  const config = loadConfig({
    NODE_ENV: 'test',
    SESSION_SECRET: 'test-session-secret-0123456789',
    COOKIE_SECURE: 'false',
    RATE_LIMIT_MAX: '10000',
    RATE_LIMIT_WINDOW_MS: '60000',
    LOGIN_RATE_LIMIT_MAX: '10000',
    LOGIN_RATE_LIMIT_WINDOW_MS: '60000',
    ...env,
  } as NodeJS.ProcessEnv);

  const app = buildApp({ config, logger: createLogger('error') });
  await runMigrations();
  await seedCatalog();

  const server: Server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  async function inject(options: InjectOptions): Promise<TestResponse> {
    const url = new URL(options.url, baseUrl);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      url.searchParams.set(key, value);
    }

    const headers: Record<string, string> = { ...options.headers };
    const cookiePairs = Object.entries(options.cookies ?? {}).map(
      ([name, value]) => `${name}=${value}`,
    );
    if (cookiePairs.length > 0) headers.cookie = cookiePairs.join('; ');

    const method = (options.method ?? 'GET').toUpperCase();
    let body: string | undefined;
    if (options.payload !== undefined && method !== 'GET' && method !== 'HEAD') {
      headers['content-type'] ??= 'application/json';
      body =
        typeof options.payload === 'string'
          ? options.payload
          : JSON.stringify(options.payload);
    }

    const response = await fetch(url, {
      method,
      headers,
      body,
      redirect: 'manual',
    });

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    const text = await response.text();
    let parsed: unknown;
    return {
      statusCode: response.status,
      headers: responseHeaders,
      cookies: (response.headers.getSetCookie?.() ?? []).map(parseSetCookie),
      json: <T = Record<string, unknown>>(): T => {
        if (parsed === undefined) parsed = text.length > 0 ? JSON.parse(text) : {};
        return parsed as T;
      },
    };
  }

  return {
    app: { inject },
    db: { uri },
    config,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await disconnectDb();
      await replSet.stop();
    },
  };
}

/** Minimal cookie-jar client for endpoint tests. */
export function createClient(app: TestApp) {
  const jar = new Map<string, string>();

  async function request(
    method: string,
    url: string,
    options: {
      payload?: unknown;
      headers?: Record<string, string>;
      query?: Record<string, string>;
    } = {},
  ): Promise<TestResponse> {
    const headers: Record<string, string> = { ...options.headers };
    if (jar.has('csrf') && !headers['x-csrf-token']) {
      headers['x-csrf-token'] = jar.get('csrf') as string;
    }
    const response = await app.inject({
      method,
      url,
      query: options.query,
      payload: options.payload,
      cookies: Object.fromEntries(jar),
      headers,
    });
    for (const cookie of response.cookies) {
      if (cookie.value === '') jar.delete(cookie.name);
      else jar.set(cookie.name, cookie.value);
    }
    return response;
  }

  return {
    jar,
    request,
    /** Fetches the CSRF token required by every mutating request. */
    csrf: async (): Promise<string> => {
      const response = await app.inject({ method: 'GET', url: '/api/v1/auth/csrf' });
      const token = response.json<{ csrf_token: string }>().csrf_token;
      jar.set('csrf', token);
      return token;
    },
    get: (url: string, query?: Record<string, string>) => request('GET', url, { query }),
    post: (url: string, payload?: unknown) => request('POST', url, { payload }),
    patch: (url: string, payload?: unknown) => request('PATCH', url, { payload }),
    delete: (url: string) => request('DELETE', url),
    /** Registers a user and keeps the session cookie in the jar. */
    register: async (input: { email: string; name?: string; password: string }) => {
      await request('POST', '/api/v1/auth/register', {
        payload: { name: input.name ?? 'Test User', ...input },
      });
    },
    login: async (input: { email: string; password: string }) => {
      await request('POST', '/api/v1/auth/login', { payload: input });
    },
  };
}

export type Client = ReturnType<typeof createClient>;

/** Direct DB seed for roles/statuses the API cannot self-assign (test-only). */
export async function seedUser(
  _db: TestDb,
  input: {
    email: string;
    password: string;
    role?: 'customer' | 'admin';
    status?: 'active' | 'suspended';
  },
): Promise<{ id: string; email: string; password: string }> {
  const email = input.email.toLowerCase();
  const record = await User.create({
    _id: newId(),
    email,
    password_hash: await hashPassword(input.password),
    name: input.email.split('@')[0] ?? 'seeded',
    role: input.role ?? 'customer',
    status: input.status ?? 'active',
  });
  return { id: record._id, email, password: input.password };
}
