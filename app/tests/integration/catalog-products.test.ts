import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createClient,
  createTestApp,
  seedUser,
  type Client,
  type TestContext,
} from '../helpers/test-app';

/**
 * Product lifecycle, moderation, visibility and listing
 * (FR-PROD-01..06, FR-CAT-03..06, OQ-16/23/30).
 *
 * The suite walks one product through the full pipeline (draft →
 * pending_review → active → inactive → archived → restore) and checks that
 * every read path enforces the documented visibility rules.
 */
describe('products (FR-PROD-*, FR-CAT-03..06)', () => {
  let ctx: TestContext;
  let admin: Client;
  let seller: Client;
  let buyer: Client;
  let guest: Client;

  let sellerProfileId: string;
  let productId: string;
  let secondProductId: string;
  /** First-party product created by an admin (seller_id = null). */
  let firstPartyId: string;

  const electronicsAttributes = [
    { key: 'brand', value: 'Acme' },
    { key: 'model', value: 'Pulse 2' },
  ];

  const validProduct = (overrides: Record<string, unknown> = {}) => ({
    category_slug: 'electronics',
    title: 'Acme Pulse 2 headphones',
    description: 'Over-ear wireless headphones with active noise cancelling.',
    condition: 'new',
    price_minor: 12999,
    stock: 25,
    attributes: electronicsAttributes,
    ...overrides,
  });

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedUser(ctx.db, {
      email: 'root@example.com',
      password: 'Admin0Pass!xyz',
      role: 'admin',
    });
    const sellerUser = await seedUser(ctx.db, {
      email: 'seller@example.com',
      password: 'Passw0rd!xyz',
    });
    await seedUser(ctx.db, { email: 'buyer@example.com', password: 'Passw0rd!xyz' });
    expect(sellerUser.id).toBeTruthy();

    admin = createClient(ctx.app);
    await admin.csrf();
    await admin.login({ email: 'root@example.com', password: 'Admin0Pass!xyz' });

    seller = createClient(ctx.app);
    await seller.csrf();
    await seller.login({ email: 'seller@example.com', password: 'Passw0rd!xyz' });

    buyer = createClient(ctx.app);
    await buyer.csrf();
    await buyer.login({ email: 'buyer@example.com', password: 'Passw0rd!xyz' });

    guest = createClient(ctx.app);

    // Onboard the seller and get admin approval (FR-SELL-03).
    const profile = await seller.post('/api/v1/seller/profile', {
      shop_name: 'Acme Audio',
    });
    expect(profile.statusCode).toBe(201);
    sellerProfileId = profile.json().data.id;
    const approved = await admin.patch(`/api/v1/sellers/${sellerProfileId}`, {
      status: 'approved',
    });
    expect(approved.statusCode).toBe(200);
  });

  afterAll(async () => {
    await ctx.close();
  });

  // -------------------------------------------------------------------------
  // Creation & validation (FR-CAT-03/04, NFR-SEC-04)
  // -------------------------------------------------------------------------

  it('rejects product creation from guests and non-sellers', async () => {
    const guestCreate = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/products',
      payload: validProduct(),
      cookies: { csrf: 'token' },
      headers: { 'x-csrf-token': 'token' },
    });
    expect(guestCreate.statusCode).toBe(401);

    const buyerCreate = await buyer.post('/api/v1/products', validProduct());
    expect(buyerCreate.statusCode).toBe(403);
    expect(buyerCreate.json().code).toBe('SELLER_NOT_APPROVED');
  });

  it('creates a draft product for an approved seller', async () => {
    const res = await seller.post('/api/v1/products', validProduct());
    expect(res.statusCode).toBe(201);
    const data = res.json().data;
    expect(data.status).toBe('draft');
    expect(data.seller_id).toBe(sellerProfileId);
    expect(data.price).toEqual({ amount_minor: 12999, currency: 'EUR' });
    expect(data.stock).toBe(25);
    expect(data.category_slug).toBe('electronics');
    expect(data.attributes).toEqual([
      { key: 'brand', value: 'Acme', unit: null },
      { key: 'model', value: 'Pulse 2', unit: null },
    ]);
    expect(data.moderation_history).toEqual([]);
    productId = data.id;
  });

  it('validates core fields (docs/api.md §3.5)', async () => {
    const shortTitle = await seller.post(
      '/api/v1/products',
      validProduct({ title: 'x' }),
    );
    expect(shortTitle.statusCode).toBe(422);
    expect(shortTitle.json().errors[0].field).toBe('title');

    const badPrice = await seller.post(
      '/api/v1/products',
      validProduct({ price_minor: -1 }),
    );
    expect(badPrice.statusCode).toBe(422);

    const badCondition = await seller.post(
      '/api/v1/products',
      validProduct({ condition: 'mint' }),
    );
    expect(badCondition.statusCode).toBe(422);

    const unknownCategory = await seller.post(
      '/api/v1/products',
      validProduct({ category_slug: 'not-a-category' }),
    );
    expect(unknownCategory.statusCode).toBe(422);
    expect(unknownCategory.json().errors[0].code).toBe('UNKNOWN_CATEGORY');
  });

  it('rejects any currency but EUR (OQ-07)', async () => {
    const res = await seller.post('/api/v1/products', validProduct({ currency: 'USD' }));
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[0].field).toBe('currency');
  });

  it('enforces required attributes (FR-CAT-03)', async () => {
    const res = await seller.post(
      '/api/v1/products',
      validProduct({ attributes: [{ key: 'model', value: 'Pulse 2' }] }),
    );
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('MISSING_REQUIRED_ATTRIBUTE');
    expect(res.json().errors.map((e: { field: string }) => e.field)).toContain(
      'attributes.brand',
    );
  });

  it('rejects wrong attribute types and unknown keys (FR-CAT-04)', async () => {
    const wrongType = await seller.post(
      '/api/v1/products',
      validProduct({
        attributes: [
          { key: 'brand', value: 42 },
          { key: 'model', value: 'Pulse 2' },
        ],
      }),
    );
    expect(wrongType.statusCode).toBe(422);
    expect(wrongType.json().code).toBe('ATTRIBUTE_TYPE_MISMATCH');

    const unknownKey = await seller.post(
      '/api/v1/products',
      validProduct({
        attributes: [...electronicsAttributes, { key: 'colour', value: 'black' }],
      }),
    );
    expect(unknownKey.statusCode).toBe(422);
    expect(unknownKey.json().errors[0].code).toBe('UNKNOWN_ATTRIBUTE');

    const duplicate = await seller.post(
      '/api/v1/products',
      validProduct({
        attributes: [...electronicsAttributes, { key: 'brand', value: 'Acme' }],
      }),
    );
    expect(duplicate.statusCode).toBe(422);
    expect(duplicate.json().errors[0].code).toBe('DUPLICATE_ATTRIBUTE');
  });

  it('never trusts a client-supplied seller_id', async () => {
    const spoofed = await seller.post(
      '/api/v1/products',
      validProduct({ seller_id: 'someone-elses-profile' }),
    );
    expect(spoofed.statusCode).toBe(403);

    const badTarget = await admin.post(
      '/api/v1/products',
      validProduct({ seller_id: 'no-such-profile' }),
    );
    expect(badTarget.statusCode).toBe(409);
    expect(badTarget.json().code).toBe('STATE_CONFLICT');
  });

  it('creates a first-party product for the admin catalog (domain §5.8)', async () => {
    const res = await admin.post(
      '/api/v1/products',
      validProduct({
        title: 'First-party reference unit',
        price_minor: 4999,
        attributes: [
          { key: 'brand', value: 'Acme' },
          { key: 'model', value: 'Demo' },
        ],
      }),
    );
    expect(res.statusCode).toBe(201);
    expect(res.json().data.seller_id).toBeNull();
    firstPartyId = res.json().data.id;

    await admin.post(`/api/v1/products/${firstPartyId}/submit`);
    const approved = await admin.post(`/api/v1/products/${firstPartyId}/approve`);
    expect(approved.statusCode).toBe(200);
    expect(approved.json().data.status).toBe('active');
  });

  // -------------------------------------------------------------------------
  // Moderation pipeline (FR-PROD-01/04, OQ-23)
  // -------------------------------------------------------------------------

  it('submits the draft for review (FR-PROD-01)', async () => {
    const res = await seller.post(`/api/v1/products/${productId}/submit`);
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('pending_review');
    expect(res.json().data.moderation_history).toHaveLength(1);
    expect(res.json().data.moderation_history[0].action).toBe('submitted');
  });

  it('refuses a second submit (ILLEGAL_STATE_TRANSITION)', async () => {
    const res = await seller.post(`/api/v1/products/${productId}/submit`);
    expect(res.statusCode).toBe(422);
    expect(res.json().code).toBe('ILLEGAL_STATE_TRANSITION');
  });

  it('requires admin rights to approve or reject', async () => {
    const bySeller = await seller.post(`/api/v1/products/${productId}/approve`);
    expect(bySeller.statusCode).toBe(403);

    const byBuyer = await buyer.post(`/api/v1/products/${productId}/approve`);
    expect(byBuyer.statusCode).toBe(403);
  });

  it('approves the product and publishes it (FR-PROD-04, OQ-23)', async () => {
    const res = await admin.post(`/api/v1/products/${productId}/approve`);
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('active');
    expect(res.json().data.moderation_history).toHaveLength(2);
    expect(res.json().data.moderation_history[1].action).toBe('approved');
  });

  it('rejects a pending product back to draft with a reason', async () => {
    const created = await seller.post(
      '/api/v1/products',
      validProduct({ title: 'Second listing for rejection' }),
    );
    expect(created.statusCode).toBe(201);
    secondProductId = created.json().data.id;
    await seller.post(`/api/v1/products/${secondProductId}/submit`);

    const tooShort = await admin.post(`/api/v1/products/${secondProductId}/reject`, {
      reason: 'short',
    });
    expect(tooShort.statusCode).toBe(422);
    expect(tooShort.json().code).toBe('REASON_TOO_SHORT');

    const rejected = await admin.post(`/api/v1/products/${secondProductId}/reject`, {
      reason: 'Title does not describe the item accurately.',
    });
    expect(rejected.statusCode).toBe(200);
    expect(rejected.json().data.status).toBe('draft');
    const history = rejected.json().data.moderation_history;
    expect(history[history.length - 1].action).toBe('rejected');
    expect(history[history.length - 1].reason).toBe(
      'Title does not describe the item accurately.',
    );
  });

  // -------------------------------------------------------------------------
  // Reads & visibility (FR-PROD-02/03, OQ-16)
  // -------------------------------------------------------------------------

  it('shows active products to guests without moderation history', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/products/${productId}`,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('active');
    expect(res.json().data.moderation_history).toBeUndefined();
  });

  it('hides non-active products from non-owners (FR-PROD-03)', async () => {
    const guestView = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/products/${secondProductId}`,
    });
    expect(guestView.statusCode).toBe(404);

    const buyerView = await buyer.get(`/api/v1/products/${secondProductId}`);
    expect(buyerView.statusCode).toBe(404);

    // The owner still sees their own draft plus the moderation trail.
    const ownerView = await seller.get(`/api/v1/products/${secondProductId}`);
    expect(ownerView.statusCode).toBe(200);
    expect(ownerView.json().data.status).toBe('draft');
    expect(ownerView.json().data.moderation_history.length).toBeGreaterThan(0);
  });

  it('denies a non-active status filter to the public (OQ-16)', async () => {
    const res = await buyer.get('/api/v1/products', { status: 'draft' });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('FORBIDDEN');

    // The owning seller may scope their own queue by status.
    const ownQueue = await seller.get('/api/v1/products', {
      seller_id: sellerProfileId,
      status: 'draft',
    });
    expect(ownQueue.statusCode).toBe(200);
    expect((ownQueue.json().data as Array<{ id: string }>).map((p) => p.id)).toContain(
      secondProductId,
    );
  });

  it('rejects unknown filters and sorts (api.md §1.2)', async () => {
    const unknownFilter = await guest.get('/api/v1/products', { q: 'headphones' });
    expect(unknownFilter.statusCode).toBe(400);
    expect(unknownFilter.json().code).toBe('UNKNOWN_FILTER');

    const attrFilter = await guest.get('/api/v1/products', { attr_brand: 'Acme' });
    expect(attrFilter.statusCode).toBe(400);
    expect(attrFilter.json().code).toBe('UNKNOWN_FILTER');

    const badSort = await guest.get('/api/v1/products', { sort: 'cheapest' });
    expect(badSort.statusCode).toBe(400);
    expect(badSort.json().code).toBe('INVALID_SORT');
  });

  it('lists, filters and paginates public products', async () => {
    const all = await guest.get('/api/v1/products');
    expect(all.statusCode).toBe(200);
    expect(all.json().page.total).toBeGreaterThanOrEqual(1);
    expect((all.json().data as Array<{ id: string }>).map((p) => p.id)).toContain(
      productId,
    );

    const byCategory = await guest.get('/api/v1/products', { category: 'electronics' });
    expect(byCategory.statusCode).toBe(200);
    expect(
      (byCategory.json().data as Array<{ category_slug: string }>).every(
        (p) => p.category_slug === 'electronics',
      ),
    ).toBe(true);

    const unknownCategory = await guest.get('/api/v1/products', { category: 'nope' });
    expect(unknownCategory.statusCode).toBe(200);
    expect(unknownCategory.json().data).toEqual([]);

    const priceRange = await guest.get('/api/v1/products', {
      min_price: '10000',
      max_price: '15000',
    });
    expect(priceRange.statusCode).toBe(200);
    expect(
      (priceRange.json().data as Array<{ price: { amount_minor: number } }>).every(
        (p) => p.price.amount_minor >= 10000 && p.price.amount_minor <= 15000,
      ),
    ).toBe(true);

    const sorted = await guest.get('/api/v1/products', { sort: 'price_desc' });
    const prices = (sorted.json().data as Array<{ price: { amount_minor: number } }>).map(
      (p) => p.price.amount_minor,
    );
    expect([...prices].sort((a, b) => b - a)).toEqual(prices);

    const paged = await guest.get('/api/v1/products', { limit: '1', offset: '0' });
    expect(paged.json().page.limit).toBe(1);
    expect(paged.json().data).toHaveLength(1);
    expect(paged.json().page.has_more).toBe(true);
  });

  // -------------------------------------------------------------------------
  // Lifecycle: delist, archive, restore (FR-PROD-05, OQ-16/30)
  // -------------------------------------------------------------------------

  it('lets the owner delist an active product', async () => {
    const res = await seller.post(`/api/v1/products/${productId}/deactivate`);
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('inactive');

    // Hidden from the public immediately.
    const guestView = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/products/${productId}`,
    });
    expect(guestView.statusCode).toBe(404);
  });

  it('moves an inactive product back to draft when edited (OQ-30)', async () => {
    const res = await seller.patch(`/api/v1/products/${productId}`, {
      price_minor: 11999,
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.status).toBe('draft');
    expect(res.json().data.price.amount_minor).toBe(11999);
  });

  it('re-reviews an edited product through the pipeline', async () => {
    const submitted = await seller.post(`/api/v1/products/${productId}/submit`);
    expect(submitted.statusCode).toBe(200);
    expect(submitted.json().data.status).toBe('pending_review');

    const approved = await admin.post(`/api/v1/products/${productId}/approve`);
    expect(approved.statusCode).toBe(200);
    expect(approved.json().data.status).toBe('active');
  });

  it('archives an inactive product and blocks edits while archived', async () => {
    await seller.post(`/api/v1/products/${productId}/deactivate`);

    const archived = await seller.post(`/api/v1/products/${productId}/archive`);
    expect(archived.statusCode).toBe(200);
    expect(archived.json().data.status).toBe('archived');
    expect(archived.json().data.archived_at).toBeTruthy();

    const edit = await seller.patch(`/api/v1/products/${productId}`, {
      title: 'Cannot edit an archived product',
    });
    expect(edit.statusCode).toBe(422);
    expect(edit.json().code).toBe('ILLEGAL_STATE_TRANSITION');
  });

  it('restores an archived product as admin only (OQ-30)', async () => {
    const byOwner = await seller.post(`/api/v1/products/${productId}/restore`);
    expect(byOwner.statusCode).toBe(403);

    const byAdmin = await admin.post(`/api/v1/products/${productId}/restore`);
    expect(byAdmin.statusCode).toBe(200);
    expect(byAdmin.json().data.status).toBe('inactive');
    expect(byAdmin.json().data.archived_at).toBeNull();
  });

  it('refuses illegal transitions out of the pipeline', async () => {
    const inactive = await seller.post(`/api/v1/products/${productId}/submit`);
    expect(inactive.statusCode).toBe(422);
    expect(inactive.json().code).toBe('ILLEGAL_STATE_TRANSITION');

    const archived = await seller.post(`/api/v1/products/${secondProductId}/archive`);
    expect(archived.statusCode).toBe(422);
  });

  // -------------------------------------------------------------------------
  // Ownership, suspension, soft delete (FR-PROD-02/06, OQ-16)
  // -------------------------------------------------------------------------

  it('allows only the owner or an admin to edit', async () => {
    const byBuyer = await buyer.patch(`/api/v1/products/${secondProductId}`, {
      title: 'Hijacked title attempt',
    });
    expect(byBuyer.statusCode).toBe(403);

    const byAdmin = await admin.patch(`/api/v1/products/${secondProductId}`, {
      description: 'An admin can edit any product description here.',
    });
    expect(byAdmin.statusCode).toBe(200);
  });

  it('hides a suspended seller’s products and makes them read-only (OQ-16)', async () => {
    // Put the first product back into the public view for this check:
    // restored products sit in `inactive`; the edit arrow moves them to draft.
    await seller.patch(`/api/v1/products/${productId}`, { price_minor: 11999 });
    await seller.post(`/api/v1/products/${productId}/submit`);
    const republished = await admin.post(`/api/v1/products/${productId}/approve`);
    expect(republished.json().data.status).toBe('active');

    const suspended = await admin.patch(`/api/v1/sellers/${sellerProfileId}`, {
      status: 'suspended',
    });
    expect(suspended.statusCode).toBe(200);

    const guestList = await guest.get('/api/v1/products', {
      seller_id: sellerProfileId,
    });
    expect(guestList.json().data).toEqual([]);

    const guestView = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/products/${productId}`,
    });
    expect(guestView.statusCode).toBe(404);

    const write = await seller.patch(`/api/v1/products/${secondProductId}`, {
      price_minor: 999,
    });
    expect(write.statusCode).toBe(403);
    expect(write.json().code).toBe('FORBIDDEN');

    // Admins still see everything.
    const adminView = await admin.get(`/api/v1/products/${productId}`);
    expect(adminView.statusCode).toBe(200);

    const restored = await admin.patch(`/api/v1/sellers/${sellerProfileId}`, {
      status: 'approved',
    });
    expect(restored.statusCode).toBe(200);
  });

  it('soft-deletes as admin only and hides the product forever (FR-PROD-06)', async () => {
    const byOwner = await seller.delete(`/api/v1/products/${secondProductId}`);
    expect(byOwner.statusCode).toBe(403);

    const deleted = await admin.delete(`/api/v1/products/${secondProductId}`);
    expect(deleted.statusCode).toBe(204);

    const guestView = await ctx.app.inject({
      method: 'GET',
      url: `/api/v1/products/${secondProductId}`,
    });
    expect(guestView.statusCode).toBe(404);

    const adminView = await admin.get(`/api/v1/products/${secondProductId}`);
    expect(adminView.statusCode).toBe(404);

    const again = await admin.delete(`/api/v1/products/${secondProductId}`);
    expect(again.statusCode).toBe(404);

    const list = await admin.get('/api/v1/products', { status: 'draft' });
    expect((list.json().data as Array<{ id: string }>).map((p) => p.id)).not.toContain(
      secondProductId,
    );
  });

  it('audits product lifecycle decisions', async () => {
    const logs = await admin.get('/api/v1/admin/audit-logs', {
      action: 'product.approved',
    });
    expect(logs.statusCode).toBe(200);
    expect(
      (logs.json().data as Array<{ target_id: string }>).some(
        (entry) => entry.target_id === productId,
      ),
    ).toBe(true);
  });

  // -------------------------------------------------------------------------
  // Category change & shared core (FR-CAT-05/06)
  // -------------------------------------------------------------------------

  const vehicleAttributes = [
    { key: 'vin', value: '1HGCM82633A123456' },
    { key: 'year', value: 2019 },
    { key: 'mileage_km', value: 84000 },
    { key: 'fuel_type', value: 'petrol' },
    { key: 'transmission', value: 'automatic' },
  ];

  it('revalidates attributes when the category changes (FR-CAT-05)', async () => {
    const created = await seller.post('/api/v1/products', validProduct());
    expect(created.statusCode).toBe(201);
    const id = created.json().data.id as string;

    // Moving without a new set revalidates the existing values against the
    // target category: brand/model don't exist there and every required
    // vehicle attribute is missing → 422, category untouched (atomic).
    const blindMove = await seller.patch(`/api/v1/products/${id}`, {
      category_slug: 'vehicles',
    });
    expect(blindMove.statusCode).toBe(422);
    expect(blindMove.json().code).toBe('MISSING_REQUIRED_ATTRIBUTE');
    expect(
      blindMove.json().errors.map((error: { field: string }) => error.field),
    ).toContain('attributes.vin');
    const unchanged = await seller.get(`/api/v1/products/${id}`);
    expect(unchanged.json().data.category_slug).toBe('electronics');

    // A complete set for the target category succeeds and rewrites the rows.
    const moved = await seller.patch(`/api/v1/products/${id}`, {
      category_slug: 'vehicles',
      attributes: vehicleAttributes,
    });
    expect(moved.statusCode).toBe(200);
    expect(moved.json().data.category_slug).toBe('vehicles');

    // The old category's values are gone, not carried over.
    const detail = await seller.get(`/api/v1/products/${id}`);
    const keys = (detail.json().data.attributes as Array<{ key: string }>).map(
      (attribute) => attribute.key,
    );
    expect(keys).toEqual(['vin', 'year', 'mileage_km', 'fuel_type', 'transmission']);
  });

  it('keeps one shared product core regardless of category (FR-CAT-06)', async () => {
    const electronics = await seller.post('/api/v1/products', validProduct());
    const vehicles = await seller.post(
      '/api/v1/products',
      validProduct({
        category_slug: 'vehicles',
        title: '2019 family sedan',
        description: 'Full service history, one owner.',
        attributes: vehicleAttributes,
      }),
    );
    expect(electronics.statusCode).toBe(201);
    expect(vehicles.statusCode).toBe(201);

    // Identical core shape for both categories; category-specific data
    // lives only in attributes, never as extra top-level fields.
    const coreFields = ['title', 'description', 'condition', 'price', 'stock', 'images'];
    for (const data of [electronics.json().data, vehicles.json().data]) {
      for (const field of coreFields) expect(data).toHaveProperty(field);
    }

    const vehicleData = vehicles.json().data;
    expect(vehicleData.price).toEqual({ amount_minor: 12999, currency: 'EUR' });
    expect(vehicleData.condition).toBe('new');
    expect(vehicleData.stock).toBe(25);
    expect(vehicleData.images).toEqual([]);
    expect(Object.keys(vehicleData)).not.toContain('vin');
  });
});
