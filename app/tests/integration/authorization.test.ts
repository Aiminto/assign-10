import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createClient,
  createTestApp,
  seedUser,
  type TestContext,
} from '../helpers/test-app';

describe('authorization matrix (docs/api.md §4, NFR-SEC-03)', () => {
  let ctx: TestContext;
  let adminId: string;
  let customerId: string;
  let adminClient: ReturnType<typeof createClient>;
  let customerClient: ReturnType<typeof createClient>;

  beforeAll(async () => {
    ctx = await createTestApp();
    const admin = await seedUser(ctx.db, {
      email: 'root@example.com',
      password: 'Admin0Pass!xyz',
      role: 'admin',
    });
    const customer = await seedUser(ctx.db, {
      email: 'shopper@example.com',
      password: 'Passw0rd!xyz',
    });
    adminId = admin.id;
    customerId = customer.id;

    adminClient = createClient(ctx.app);
    await adminClient.csrf();
    await adminClient.login({ email: 'root@example.com', password: 'Admin0Pass!xyz' });

    customerClient = createClient(ctx.app);
    await customerClient.csrf();
    await customerClient.login({
      email: 'shopper@example.com',
      password: 'Passw0rd!xyz',
    });
  });

  afterAll(async () => {
    await ctx.close();
  });

  const adminOnlyGets = ['/api/v1/users', '/api/v1/sellers', '/api/v1/admin/audit-logs'];

  it('guests get 401 on protected reads', async () => {
    for (const url of [...adminOnlyGets, '/api/v1/auth/me', '/api/v1/seller/profile']) {
      const res = await ctx.app.inject({ method: 'GET', url });
      expect(res.statusCode, `${url} for guest`).toBe(401);
      expect(res.json().code).toBe('AUTH_REQUIRED');
    }
  });

  it('customers get 403 on admin reads', async () => {
    for (const url of adminOnlyGets) {
      const res = await customerClient.get(url);
      expect(res.statusCode, `${url} for customer`).toBe(403);
      expect(res.json().code).toBe('FORBIDDEN');
    }
  });

  it('customers cannot mutate another user (403/404 scope)', async () => {
    const res = await customerClient.patch(`/api/v1/users/${adminId}`, { role: 'admin' });
    expect(res.statusCode).toBe(403);
  });

  it('customers can read their own profile', async () => {
    const res = await customerClient.get('/api/v1/users/me');
    expect(res.statusCode).toBe(200);
    expect(res.json().data.role).toBe('customer');
  });

  it('admins pass the same checks', async () => {
    for (const url of adminOnlyGets) {
      const res = await adminClient.get(url);
      expect(res.statusCode, `${url} for admin`).toBe(200);
    }
  });

  it('admin role assignment unlocks admin endpoints for that user', async () => {
    const promoted = await seedUser(ctx.db, {
      email: 'promoted@example.com',
      password: 'Passw0rd!xyz',
    });
    const client = createClient(ctx.app);
    await client.csrf();
    await client.login({ email: promoted.email, password: promoted.password });
    expect((await client.get('/api/v1/users')).statusCode).toBe(403);

    const grant = await adminClient.patch(`/api/v1/users/${promoted.id}`, {
      role: 'admin',
    });
    expect(grant.statusCode).toBe(200);

    // Role is read from the session on every request — no re-login needed.
    expect((await client.get('/api/v1/users')).statusCode).toBe(200);
  });

  it('rejects mutations without a CSRF token even for admins', async () => {
    const res = await ctx.app.inject({
      method: 'PATCH',
      url: `/api/v1/users/${customerId}`,
      payload: { status: 'suspended' },
      cookies: { sid: adminClient.jar.get('sid') as string },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('CSRF_INVALID');
  });

  it('audits every role denial (FR-AUTH-05)', async () => {
    const denied = await customerClient.get('/api/v1/users');
    expect(denied.statusCode).toBe(403);

    const logs = await adminClient.get('/api/v1/admin/audit-logs', {
      action: 'authz.denied',
    });
    expect(logs.statusCode).toBe(200);
    const entry = logs
      .json()
      .data.find(
        (e: { actor_user_id: string; target_id: string }) =>
          e.actor_user_id === customerId && e.target_id === 'GET /api/v1/users',
      );
    expect(entry).toBeTruthy();
    expect(entry.payload.required).toBe('admin');
    expect(entry.request_id).toBeTruthy();
  });
});
