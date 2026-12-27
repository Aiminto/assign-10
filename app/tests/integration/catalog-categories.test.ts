import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  createClient,
  createTestApp,
  seedUser,
  type Client,
  type TestContext,
} from '../helpers/test-app';

describe('categories & attribute definitions (FR-CAT-01/02, FR-ADMIN-02)', () => {
  let ctx: TestContext;
  let admin: Client;
  let customer: Client;
  let categoryId: string;
  let attributeId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    await seedUser(ctx.db, {
      email: 'root@example.com',
      password: 'Admin0Pass!xyz',
      role: 'admin',
    });
    await seedUser(ctx.db, { email: 'shopper@example.com', password: 'Passw0rd!xyz' });

    admin = createClient(ctx.app);
    await admin.csrf();
    await admin.login({ email: 'root@example.com', password: 'Admin0Pass!xyz' });

    customer = createClient(ctx.app);
    await customer.csrf();
    await customer.login({ email: 'shopper@example.com', password: 'Passw0rd!xyz' });
  });

  afterAll(async () => {
    await ctx.close();
  });

  it('serves the six seeded categories with typed attributes (FR-CAT-01/02)', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/categories' });
    expect(res.statusCode).toBe(200);
    const data = res.json().data as Array<{ slug: string; attributes: unknown[] }>;
    expect(data.map((category) => category.slug)).toEqual([
      'electronics',
      'furniture',
      'vehicles',
      'books',
      'fashion',
      'home_appliances',
    ]);
    const electronics = data[0];
    expect(electronics.attributes.length).toBeGreaterThan(0);
  });

  it('resolves a category by slug, including the underscored seed slug (OQ-33)', async () => {
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/api/v1/categories/home_appliances',
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().data.name).toBe('Home Appliances');
    expect(res.json().data.attributes.length).toBeGreaterThan(0);
  });

  it('404s an unknown slug', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/api/v1/categories/nope' });
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('NOT_FOUND');
  });

  it('requires admin rights for category mutations', async () => {
    const guest = await ctx.app.inject({
      method: 'POST',
      url: '/api/v1/categories',
      payload: { slug: 'toys', name: 'Toys', sort_order: 7 },
      cookies: { csrf: 'token' },
      headers: { 'x-csrf-token': 'token' },
    });
    expect(guest.statusCode).toBe(401);

    const denied = await customer.post('/api/v1/categories', {
      slug: 'toys',
      name: 'Toys',
      sort_order: 7,
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().code).toBe('FORBIDDEN');
  });

  it('creates a category, rejects duplicates and bad slugs', async () => {
    const created = await admin.post('/api/v1/categories', {
      slug: 'toys',
      name: 'Toys',
      sort_order: 7,
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data.slug).toBe('toys');
    expect(created.json().data.status).toBe('active');
    categoryId = created.json().data.id;

    const duplicate = await admin.post('/api/v1/categories', {
      slug: 'toys',
      name: 'Toys again',
      sort_order: 8,
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().code).toBe('STATE_CONFLICT');

    const badSlug = await admin.post('/api/v1/categories', {
      slug: 'Toys!',
      name: 'Bad slug',
      sort_order: 9,
    });
    expect(badSlug.statusCode).toBe(422);
    expect(badSlug.json().errors[0].field).toBe('slug');
  });

  it('updates a category and validates the patch', async () => {
    const renamed = await admin.patch(`/api/v1/categories/${categoryId}`, {
      name: 'Games & Toys',
      status: 'inactive',
    });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().data.name).toBe('Games & Toys');
    expect(renamed.json().data.status).toBe('inactive');

    const empty = await admin.patch(`/api/v1/categories/${categoryId}`, {});
    expect(empty.statusCode).toBe(422);

    const denied = await customer.patch(`/api/v1/categories/${categoryId}`, {
      name: 'Hijacked',
    });
    expect(denied.statusCode).toBe(403);
  });

  it('manages attribute definitions (FR-CAT-02)', async () => {
    const created = await admin.post(`/api/v1/categories/${categoryId}/attributes`, {
      key: 'min_age',
      label: 'Minimum age',
      data_type: 'number',
      is_required: false,
      is_filterable: true,
      unit: 'years',
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().data.unit).toBe('years');
    attributeId = created.json().data.id;

    const duplicate = await admin.post(`/api/v1/categories/${categoryId}/attributes`, {
      key: 'min_age',
      label: 'Duplicate',
      data_type: 'number',
      is_required: false,
      is_filterable: false,
    });
    expect(duplicate.statusCode).toBe(409);

    const unknownCategory = await admin.post(
      '/api/v1/categories/does-not-exist/attributes',
      {
        key: 'min_age',
        label: 'Orphan',
        data_type: 'number',
        is_required: false,
        is_filterable: false,
      },
    );
    expect(unknownCategory.statusCode).toBe(404);

    const denied = await customer.post(`/api/v1/categories/${categoryId}/attributes`, {
      key: 'sneaky',
      label: 'Sneaky',
      data_type: 'text',
      is_required: false,
      is_filterable: false,
    });
    expect(denied.statusCode).toBe(403);
  });

  it('rejects enum definitions without at least two values', async () => {
    const res = await admin.post(`/api/v1/categories/${categoryId}/attributes`, {
      key: 'colour',
      label: 'Colour',
      data_type: 'enum',
      enum_values: ['only-one'],
      is_required: false,
      is_filterable: true,
    });
    expect(res.statusCode).toBe(422);
    expect(res.json().errors[0].field).toBe('enum_values');
  });

  it('patches an attribute and guards enum consistency', async () => {
    const relabelled = await admin.patch(`/api/v1/attributes/${attributeId}`, {
      label: 'Age (years)',
      is_filterable: false,
    });
    expect(relabelled.statusCode).toBe(200);
    expect(relabelled.json().data.label).toBe('Age (years)');

    const badEnum = await admin.patch(`/api/v1/attributes/${attributeId}`, {
      data_type: 'enum',
      enum_values: ['one'],
    });
    expect(badEnum.statusCode).toBe(422);
    expect(badEnum.json().errors[0].field).toBe('enum_values');

    const enumOnText = await admin.patch(`/api/v1/attributes/${attributeId}`, {
      data_type: 'text',
      enum_values: ['a', 'b'],
    });
    expect(enumOnText.statusCode).toBe(422);

    const empty = await admin.patch(`/api/v1/attributes/${attributeId}`, {});
    expect(empty.statusCode).toBe(422);

    const missing = await admin.patch('/api/v1/attributes/does-not-exist', {
      label: 'Ghost',
    });
    expect(missing.statusCode).toBe(404);
  });
});
