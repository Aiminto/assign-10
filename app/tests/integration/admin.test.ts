import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createClient,
  createTestApp,
  seedUser,
  type TestContext,
} from '../helpers/test-app';

describe('admin workspace (FR-ADMIN-*)', () => {
  let ctx: TestContext;
  let adminId: string;
  let adminClient: ReturnType<typeof createClient>;

  beforeAll(async () => {
    ctx = await createTestApp();
    const admin = await seedUser(ctx.db, {
      email: 'root@example.com',
      password: 'Admin0Pass!xyz',
      role: 'admin',
    });
    adminId = admin.id;
    await seedUser(ctx.db, { email: 'one@example.com', password: 'Passw0rd!xyz' });
    await seedUser(ctx.db, { email: 'two@example.com', password: 'Passw0rd!xyz' });

    adminClient = createClient(ctx.app);
    await adminClient.csrf();
    await adminClient.login({ email: 'root@example.com', password: 'Admin0Pass!xyz' });
  });

  afterAll(async () => {
    await ctx.close();
  });

  async function newCustomer(
    email: string,
  ): Promise<{ id: string; client: ReturnType<typeof createClient> }> {
    const user = await seedUser(ctx.db, { email, password: 'Passw0rd!xyz' });
    const client = createClient(ctx.app);
    await client.csrf();
    await client.login({ email, password: 'Passw0rd!xyz' });
    return { id: user.id, client };
  }

  it('lists users with pagination metadata', async () => {
    const res = await adminClient.get('/api/v1/users', { limit: '1' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.data).toHaveLength(1);
    expect(body.page.limit).toBe(1);
    expect(body.page.total).toBeGreaterThanOrEqual(3);
    expect(body.page.has_more).toBe(true);
    expect(JSON.stringify(body)).not.toContain('password');
  });

  it('filters users by search term and status', async () => {
    const found = await adminClient.get('/api/v1/users', { q: 'one@' });
    expect(found.json().data.map((u: { email: string }) => u.email)).toContain(
      'one@example.com',
    );

    const suspended = await adminClient.get('/api/v1/users', { status: 'suspended' });
    expect(suspended.json().data).toHaveLength(0);
  });

  it('returns 404 for an unknown user', async () => {
    const res = await adminClient.get(
      '/api/v1/users/00000000-0000-0000-0000-000000000000',
    );
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('NOT_FOUND');
  });

  it('promotes a user and writes an audit record', async () => {
    const { id } = await newCustomer('promote@example.com');

    const grant = await adminClient.patch(`/api/v1/users/${id}`, { role: 'admin' });
    expect(grant.statusCode).toBe(200);
    expect(grant.json().data.role).toBe('admin');

    const logs = await adminClient.get('/api/v1/admin/audit-logs', {
      action: 'user.role_changed',
    });
    expect(logs.statusCode).toBe(200);
    const entry = logs.json().data.find((e: { target_id: string }) => e.target_id === id);
    expect(entry).toBeTruthy();
    expect(entry.payload).toEqual({ from: 'customer', to: 'admin' });
    expect(entry.request_id).toBeTruthy();
  });

  it('refuses to change the admin’s own role or status', async () => {
    const role = await adminClient.patch(`/api/v1/users/${adminId}`, {
      role: 'customer',
    });
    expect(role.statusCode).toBe(409);
    expect(role.json().code).toBe('STATE_CONFLICT');

    const status = await adminClient.patch(`/api/v1/users/${adminId}`, {
      status: 'suspended',
    });
    expect(status.statusCode).toBe(409);
  });

  it('suspends a user: sessions die immediately and login is refused (FR-ADMIN-01)', async () => {
    const { id, client } = await newCustomer('banned@example.com');
    expect((await client.get('/api/v1/users/me')).statusCode).toBe(200);

    const suspend = await adminClient.patch(`/api/v1/users/${id}`, {
      status: 'suspended',
    });
    expect(suspend.statusCode).toBe(200);
    expect(suspend.json().data.status).toBe('suspended');

    expect((await client.get('/api/v1/users/me')).statusCode).toBe(401);

    const relogin = await client.post('/api/v1/auth/login', {
      email: 'banned@example.com',
      password: 'Passw0rd!xyz',
    });
    expect(relogin.statusCode).toBe(403);
    expect(relogin.json().code).toBe('SUSPENDED');
  });

  it('resets a user password on their behalf (OQ-14 admin-assisted reset)', async () => {
    const { id, client } = await newCustomer('resetme@example.com');

    const reset = await adminClient.patch(`/api/v1/users/${id}`, {
      new_password: 'Reset0Pass!xyz',
    });
    expect(reset.statusCode).toBe(200);

    // All previous sessions are invalidated by the reset.
    expect((await client.get('/api/v1/users/me')).statusCode).toBe(401);

    const oldPassword = await client.post('/api/v1/auth/login', {
      email: 'resetme@example.com',
      password: 'Passw0rd!xyz',
    });
    expect(oldPassword.statusCode).toBe(401);

    const newPassword = await client.post('/api/v1/auth/login', {
      email: 'resetme@example.com',
      password: 'Reset0Pass!xyz',
    });
    expect(newPassword.statusCode).toBe(200);
  });

  it('rejects a password that fails the policy', async () => {
    const { id } = await newCustomer('weakreset@example.com');
    const res = await adminClient.patch(`/api/v1/users/${id}`, { new_password: 'short' });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[0].code).toBe('PASSWORD_TOO_SHORT');
  });

  it('serves audit logs filtered by actor', async () => {
    const res = await adminClient.get('/api/v1/admin/audit-logs', { actor: adminId });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.length).toBeGreaterThan(0);
    expect(res.json().page.total).toBeGreaterThan(0);
    expect(
      res
        .json()
        .data.every((e: { actor_user_id: string }) => e.actor_user_id === adminId),
    ).toBe(true);
  });
});
