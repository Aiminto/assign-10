import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createClient,
  createTestApp,
  seedUser,
  type TestContext,
} from '../helpers/test-app';

describe('seller onboarding (FR-SELL-*, S1–S3)', () => {
  let ctx: TestContext;
  let adminClient: ReturnType<typeof createClient>;
  let sellerClient: ReturnType<typeof createClient>;
  let sellerId: string;
  let profileId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedUser(ctx.db, {
      email: 'root@example.com',
      password: 'Admin0Pass!xyz',
      role: 'admin',
    });
    const seededSeller = await seedUser(ctx.db, {
      email: 'seller@example.com',
      password: 'Passw0rd!xyz',
    });
    sellerId = seededSeller.id;
    await seedUser(ctx.db, { email: 'buyer@example.com', password: 'Passw0rd!xyz' });

    adminClient = createClient(ctx.app);
    await adminClient.csrf();
    await adminClient.login({ email: 'root@example.com', password: 'Admin0Pass!xyz' });

    sellerClient = createClient(ctx.app);
    await sellerClient.csrf();
    await sellerClient.login({ email: 'seller@example.com', password: 'Passw0rd!xyz' });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('creates a pending profile and rejects a second one (409)', async () => {
    const created = await sellerClient.post('/api/v1/seller/profile', {
      shop_name: 'Ada Electronics',
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data.status).toBe('pending');
    expect(created.json().data.user_id).toBeTruthy();
    profileId = created.json().data.id;

    const duplicate = await sellerClient.post('/api/v1/seller/profile', {
      shop_name: 'Second Shop',
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().code).toBe('STATE_CONFLICT');
  });

  it('validates the shop name', async () => {
    const buyerClient = createClient(ctx.app);
    await buyerClient.csrf();
    await buyerClient.login({ email: 'buyer@example.com', password: 'Passw0rd!xyz' });

    const res = await buyerClient.post('/api/v1/seller/profile', { shop_name: 'x' });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[0].field).toBe('shop_name');
  });

  it('hides unapproved sellers from the public endpoint', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/sellers/${profileId}`,
    });
    expect(res.statusCode).toBe(404);

    const own = await sellerClient.get('/api/v1/seller/profile');
    expect(own.statusCode).toBe(200);
    expect(own.json().data.status).toBe('pending');
  });

  it('requires admin rights for the approval queue and transitions', async () => {
    const queue = await sellerClient.get('/api/v1/sellers');
    expect(queue.statusCode).toBe(403);

    const transition = await sellerClient.patch(`/api/v1/sellers/${profileId}`, {
      status: 'approved',
    });
    expect(transition.statusCode).toBe(403);
  });

  it('approves the profile, publishes it, and audits the decision', async () => {
    const approve = await adminClient.patch(`/api/v1/sellers/${profileId}`, {
      status: 'approved',
    });
    expect(approve.statusCode).toBe(200);
    expect(approve.json().data.status).toBe('approved');
    expect(approve.json().data.approved_at).toBeTruthy();

    const publicView = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/sellers/${profileId}`,
    });
    expect(publicView.statusCode).toBe(200);
    expect(publicView.json().data.shop_name).toBe('Ada Electronics');

    const logs = await adminClient.get('/api/v1/admin/audit-logs', {
      action: 'seller_profile.approved',
    });
    expect(
      logs.json().data.some((e: { target_id: string }) => e.target_id === profileId),
    ).toBe(true);

    const queue = await adminClient.get('/api/v1/sellers', { status: 'approved' });
    expect(queue.json().data.map((p: { id: string }) => p.id)).toContain(profileId);
  });

  it('rejects illegal state transitions (docs/domain.md §4.2)', async () => {
    const again = await adminClient.patch(`/api/v1/sellers/${profileId}`, {
      status: 'approved',
    });
    expect(again.statusCode).toBe(422);
    expect(again.json().code).toBe('ILLEGAL_STATE_TRANSITION');
  });

  it('suspends and restores a seller', async () => {
    const suspend = await adminClient.patch(`/api/v1/sellers/${profileId}`, {
      status: 'suspended',
    });
    expect(suspend.statusCode).toBe(200);
    expect(suspend.json().data.status).toBe('suspended');

    // Suspended sellers disappear from the public view (OQ-16).
    const hidden = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/sellers/${profileId}`,
    });
    expect(hidden.statusCode).toBe(404);

    const restore = await adminClient.patch(`/api/v1/sellers/${profileId}`, {
      status: 'approved',
    });
    expect(restore.statusCode).toBe(200);
    expect(restore.json().data.status).toBe('approved');
    expect(restore.json().data.user_id).toBe(sellerId);
  });

  it('requires authentication for applying as a seller', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/seller/profile',
      payload: { shop_name: 'No Auth Shop' },
      cookies: { csrf: 'token' },
      headers: { 'x-csrf-token': 'token' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('AUTH_REQUIRED');
  });
});
