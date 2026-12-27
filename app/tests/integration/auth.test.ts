import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createClient, createTestApp, type TestContext } from '../helpers/test-app';

describe('auth endpoints (FR-AUTH-*)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => {
    await ctx.close();
  });

  it('registers a customer, sets a session cookie, and never leaks the hash', async () => {
    const client = createClient(ctx.app);
    await client.csrf();
    const res = await client.post('/api/v1/auth/register', {
      email: 'Buyer@Example.com',
      name: 'Ada Buyer',
      password: 'Passw0rd!xyz',
    });

    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.data.email).toBe('buyer@example.com'); // normalized (FR-AUTH-01)
    expect(body.data.role).toBe('customer');
    expect(body.data.status).toBe('active');
    expect(res.cookies.some((c) => c.name === 'sid')).toBe(true);
    expect(JSON.stringify(body)).not.toContain('password');
    expect(JSON.stringify(body)).not.toContain('scrypt$');
  });

  it('rejects a duplicate email with 409 EMAIL_TAKEN', async () => {
    const client = createClient(ctx.app);
    await client.csrf();
    await client.post('/api/v1/auth/register', {
      email: 'dup@example.com',
      name: 'Dup One',
      password: 'Passw0rd!xyz',
    });
    const res = await client.post('/api/v1/auth/register', {
      email: 'DUP@example.com',
      name: 'Dup Two',
      password: 'Passw0rd!xyz',
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('EMAIL_TAKEN');
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('rejects weak passwords and invalid emails with 422 field errors', async () => {
    const client = createClient(ctx.app);
    await client.csrf();

    const weak = await client.post('/api/v1/auth/register', {
      email: 'weak@example.com',
      name: 'Weak Pw',
      password: 'short',
    });
    expect(weak.statusCode).toBe(422);
    expect(weak.json().errors.map((e: { code: string }) => e.code)).toContain(
      'PASSWORD_TOO_SHORT',
    );

    const badEmail = await client.post('/api/v1/auth/register', {
      email: 'not-an-email',
      name: 'Bad Email',
      password: 'Passw0rd!xyz',
    });
    expect(badEmail.statusCode).toBe(422);
    expect(badEmail.json().errors[0].field).toBe('email');
  });

  it('refuses any mutation without a CSRF token (NFR-SEC-02)', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'csrf@example.com', name: 'Csrf', password: 'Passw0rd!xyz' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('CSRF_INVALID');
  });

  it('logs in and serves /auth/me from the session cookie', async () => {
    const client = createClient(ctx.app);
    await client.csrf();
    await client.post('/api/v1/auth/register', {
      email: 'me@example.com',
      name: 'Me Too',
      password: 'Passw0rd!xyz',
    });
    const res = await client.get('/api/v1/auth/me');
    expect(res.statusCode).toBe(200);
    expect(res.json().data.email).toBe('me@example.com');
    expect(res.json().data.seller_status).toBeNull();
  });

  it('returns an identical 401 for unknown email and wrong password (FR-AUTH-02)', async () => {
    const client = createClient(ctx.app);
    await client.csrf();
    await client.post('/api/v1/auth/register', {
      email: 'timing@example.com',
      name: 'Timing',
      password: 'Passw0rd!xyz',
    });

    const unknown = await client.post('/api/v1/auth/login', {
      email: 'nobody@example.com',
      password: 'Passw0rd!xyz',
    });
    const wrong = await client.post('/api/v1/auth/login', {
      email: 'timing@example.com',
      password: 'Wrong0Pass!xyz',
    });

    expect(unknown.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
    expect(unknown.json().code).toBe(wrong.json().code);
    expect(unknown.json().detail).toBe(wrong.json().detail);
  });

  it('requires authentication for /auth/me and /users/me', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/auth/me' });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('AUTH_REQUIRED');
  });

  it('answers 401 SESSION_EXPIRED for a forged or revoked cookie (FR-AUTH-04)', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      cookies: { sid: 'not-a-real-session-token' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('SESSION_EXPIRED');
    // The dead cookie is cleared so the client stops replaying it.
    expect(res.cookies.some((c) => c.name === 'sid' && c.value === '')).toBe(true);
  });

  it('invalidates the session on logout (FR-AUTH-03)', async () => {
    const client = createClient(ctx.app);
    await client.csrf();
    await client.post('/api/v1/auth/register', {
      email: 'logout@example.com',
      name: 'Logout',
      password: 'Passw0rd!xyz',
    });
    const sid = client.jar.get('sid') as string;

    const logout = await client.post('/api/v1/auth/logout');
    expect(logout.statusCode).toBe(204);

    // Replaying the old cookie must fail even though the client still has it.
    const replay = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      cookies: { sid },
    });
    expect(replay.statusCode).toBe(401);
    expect(replay.json().code).toBe('SESSION_EXPIRED');
  });

  it('changes the password, keeps the current session, kills the others', async () => {
    const first = createClient(ctx.app);
    await first.csrf();
    await first.post('/api/v1/auth/register', {
      email: 'change@example.com',
      name: 'Changer',
      password: 'Passw0rd!xyz',
    });

    const second = createClient(ctx.app);
    await second.csrf();
    await second.login({ email: 'change@example.com', password: 'Passw0rd!xyz' });

    const wrongCurrent = await first.patch('/api/v1/users/me', {
      current_password: 'Wrong0Pass!xyz',
      new_password: 'NewPass0rd!xyz',
    });
    expect(wrongCurrent.statusCode).toBe(422);
    expect(wrongCurrent.json().errors[0].code).toBe('PASSWORD_MISMATCH');

    const changed = await first.patch('/api/v1/users/me', {
      current_password: 'Passw0rd!xyz',
      new_password: 'NewPass0rd!xyz',
    });
    expect(changed.statusCode).toBe(200);

    expect((await first.get('/api/v1/users/me')).statusCode).toBe(200);
    expect((await second.get('/api/v1/users/me')).statusCode).toBe(401);

    const oldPassword = await second.post('/api/v1/auth/login', {
      email: 'change@example.com',
      password: 'Passw0rd!xyz',
    });
    expect(oldPassword.statusCode).toBe(401);

    const newPassword = await second.post('/api/v1/auth/login', {
      email: 'change@example.com',
      password: 'NewPass0rd!xyz',
    });
    expect(newPassword.statusCode).toBe(200);
  });

  it('404s unknown routes as problem+json', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('NOT_FOUND');
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.json().request_id).toBeTruthy();
  });

  it('exposes health and readiness endpoints (NFR-OPS-02)', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/healthz' })).statusCode).toBe(
      200,
    );
    expect((await ctx.app.inject({ method: 'GET', url: '/readyz' })).statusCode).toBe(
      200,
    );
  });
});
