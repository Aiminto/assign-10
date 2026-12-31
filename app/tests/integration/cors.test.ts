import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestApp, type TestContext } from '../helpers/test-app';

const ALLOWED = 'https://shop.example.com';
const OTHER = 'https://evil.example.org';

describe('CORS allow-list (ADR-014: storefront is a separate deployment)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp({ WEB_ORIGINS: ALLOWED });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('answers preflights from an allowed origin with credentials support', async () => {
    const res = await ctx.app.inject({
      method: 'OPTIONS',
      url: '/api/v1/products',
      headers: {
        origin: ALLOWED,
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type, x-csrf-token',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['access-control-allow-headers']).toContain('x-csrf-token');
    expect(res.headers['access-control-allow-methods']).toContain('POST');
    expect(res.headers['vary']).toContain('Origin');
  });

  it('answers preflights from an unknown origin without CORS headers', async () => {
    const res = await ctx.app.inject({
      method: 'OPTIONS',
      url: '/api/v1/products',
      headers: {
        origin: OTHER,
        'access-control-request-method': 'POST',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
    expect(res.headers['access-control-allow-credentials']).toBeUndefined();
  });

  it('adds CORS headers to actual requests from an allowed origin', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { origin: ALLOWED },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'ok' });
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-credentials']).toBe('true');
    expect(res.headers['vary']).toContain('Origin');
  });

  it('leaves responses untouched for other origins (the browser blocks them)', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/healthz',
      headers: { origin: OTHER },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('does not treat a plain OPTIONS probe as a preflight', async () => {
    const res = await ctx.app.inject({
      method: 'OPTIONS',
      url: '/healthz',
      headers: { origin: ALLOWED },
    });

    // No Access-Control-Request-Method → passes through to normal routing
    // instead of receiving the preflight answer.
    expect(res.statusCode).not.toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe(ALLOWED);
    expect(res.headers['access-control-allow-methods']).toBeUndefined();
  });
});
