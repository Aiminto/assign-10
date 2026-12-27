import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createClient, createTestApp, type TestContext } from '../helpers/test-app';

describe('rate limiting (NFR-SEC-08)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp({
      LOGIN_RATE_LIMIT_MAX: '3',
      LOGIN_RATE_LIMIT_WINDOW_MS: '60000',
      RATE_LIMIT_MAX: '500',
    });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('throttles repeated login attempts per account and IP', async () => {
    const client = createClient(ctx.app);
    await client.csrf();

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const res = await client.post('/api/v1/auth/login', {
        email: 'brute@example.com',
        password: 'Wrong0Pass!xyz',
      });
      expect(res.statusCode).toBe(401);
    }

    const blocked = await client.post('/api/v1/auth/login', {
      email: 'brute@example.com',
      password: 'Wrong0Pass!xyz',
    });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().code).toBe('RATE_LIMITED');
    expect(blocked.headers['content-type']).toContain('application/problem+json');
    expect(blocked.headers['retry-after']).toBeTruthy();

    // Other accounts on the same IP are unaffected (per-account keying).
    const other = await client.post('/api/v1/auth/login', {
      email: 'someoneelse@example.com',
      password: 'Passw0rd!xyz',
    });
    expect(other.statusCode).toBe(401);
  });

  it('rejects oversized request bodies with 413 (NFR-SEC-04)', async () => {
    const client = createClient(ctx.app);
    await client.csrf();
    const res = await client.post('/api/v1/auth/register', {
      email: 'big@example.com',
      name: 'x'.repeat(200_000),
      password: 'Passw0rd!xyz',
    });
    expect(res.statusCode).toBe(413);
    expect(res.json().code).toBe('PAYLOAD_TOO_LARGE');
  });
});
