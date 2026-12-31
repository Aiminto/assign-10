import mongoose, { type ClientSession, type HydratedDocument } from 'mongoose';

import { recordAudit } from '../../shared/audit';
import { AppError, httpErrors, validation, type FieldError } from '../../shared/errors';
import { pageMeta, type PageMeta } from '../../shared/pagination';
import {
  AttributeDefinition,
  Category,
  type AttributeDefinitionRecord,
} from './category.model';
import { getHiddenSellerProfileIds, getPublicProfile } from '../sellers/seller.service';
import {
  Product,
  ProductAttribute,
  isLegalTransition,
  type ModerationEventRecord,
  type ProductRecord,
  type ProductStatus,
} from './product.model';
import type { Actor } from '../auth/auth.types';
import type {
  CreateProductInput,
  ListProductsParams,
  ProductAttributeValue,
  ProductDetail,
  ProductSummary,
  RequestCtx,
  UpdateProductInput,
} from './product.types';

/**
 * Catalog core service (FR-CAT-01..06, FR-PROD-01..06).
 *
 * Rules worth restating because they are easy to get wrong:
 * - never trust client input: `seller_id` is admin-only, currency is fixed
 *   (OQ-07), attribute values are revalidated against the definitions;
 * - multi-document writes (product + attribute rows) run inside a MongoDB
 *   transaction (ADR-013 — requires a replica set);
 * - visibility is decided here, not in controllers: guests/buyers see only
 *   `active` products of approved sellers (FR-PROD-03, OQ-16).
 */

/** Single-currency MVP — owner decision, OQ-07 (resolved 2026-12-27). */
const PLATFORM_CURRENCY = 'EUR';
/** api.md §2: >50 attributes → 413 PAYLOAD_TOO_LARGE. */
const MAX_ATTRIBUTES = 50;

const isAdmin = (actor: Actor | null): boolean => actor?.role === 'admin';

/** Products reference the seller *profile* id; null = first-party (domain §5.8). */
const isOwner = (product: ProductRecord, actor: Actor | null): boolean =>
  actor !== null &&
  actor.sellerProfileId !== null &&
  product.seller_id === actor.sellerProfileId;

/** OQ-16 (resolved): a suspended seller's products are read-only. */
function assertWritable(actor: Actor): void {
  if (actor.role !== 'admin' && actor.sellerStatus === 'suspended') {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Seller account is suspended; products are read-only.',
    );
  }
}

/** FR-PROD-02: only the owning seller or an admin may manage a product. */
function assertCanManage(product: ProductRecord, actor: Actor): void {
  if (!isAdmin(actor) && !isOwner(product, actor)) {
    throw httpErrors.forbidden();
  }
}

function resolveCurrency(currency: string | undefined): string {
  if (currency !== undefined && currency !== PLATFORM_CURRENCY) {
    throw validation([
      {
        field: 'currency',
        code: 'INVALID_CURRENCY',
        message: `Only '${PLATFORM_CURRENCY}' is supported in the MVP (OQ-07).`,
      },
    ]);
  }
  return PLATFORM_CURRENCY;
}

async function withTransaction<T>(
  fn: (session: ClientSession) => Promise<T>,
): Promise<T> {
  const session = await mongoose.startSession();
  try {
    let result!: T;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

// ---------------------------------------------------------------------------
// Attributes (FR-CAT-02..05)
// ---------------------------------------------------------------------------

interface AttributeInput {
  key: string;
  value: string | number | boolean;
}

interface ValidatedAttribute {
  definition: AttributeDefinitionRecord;
  value: string | number | boolean;
}

/** Returns a rejection reason, or null when the value matches the type. */
function typeMismatch(
  definition: AttributeDefinitionRecord,
  value: unknown,
): string | null {
  switch (definition.data_type) {
    case 'text':
      return typeof value === 'string' ? null : `Expected text for '${definition.key}'.`;
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
        ? null
        : `Expected a number for '${definition.key}'.`;
    case 'boolean':
      return typeof value === 'boolean'
        ? null
        : `Expected a boolean for '${definition.key}'.`;
    case 'enum': {
      const allowed = definition.enum_values ?? [];
      return typeof value === 'string' && allowed.includes(value)
        ? null
        : `Expected one of: ${allowed.join(', ')}.`;
    }
  }
}

function valueRow(
  definition: AttributeDefinitionRecord,
  value: string | number | boolean,
): Record<string, string | number | boolean | null> {
  return {
    attribute_definition_id: definition._id,
    value_text: definition.data_type === 'text' ? (value as string) : null,
    value_number: definition.data_type === 'number' ? (value as number) : null,
    value_boolean: definition.data_type === 'boolean' ? (value as boolean) : null,
    value_enum: definition.data_type === 'enum' ? (value as string) : null,
  };
}

/**
 * FR-CAT-03 (missing required → 422 MISSING_REQUIRED_ATTRIBUTE naming each
 * field) and FR-CAT-04 (wrong type/enum → 422 ATTRIBUTE_TYPE_MISMATCH).
 * Validation rules run in that order; the first failing rule decides the
 * top-level `code` while `errors[]` carries the per-field detail.
 */
async function validateAttributes(
  categoryId: string,
  inputs: AttributeInput[],
): Promise<ValidatedAttribute[]> {
  const definitions = await AttributeDefinition.find({ category_id: categoryId });
  const byKey = new Map(definitions.map((definition) => [definition.key, definition]));

  const details: FieldError[] = [];
  const missing: string[] = [];
  const provided = new Set<string>();

  for (const input of inputs) {
    if (provided.has(input.key)) {
      details.push({
        field: `attributes.${input.key}`,
        code: 'DUPLICATE_ATTRIBUTE',
        message: 'Attribute provided more than once.',
      });
      continue;
    }
    provided.add(input.key);

    const definition = byKey.get(input.key);
    if (!definition) {
      details.push({
        field: `attributes.${input.key}`,
        code: 'UNKNOWN_ATTRIBUTE',
        message: 'Unknown attribute for this category.',
      });
      continue;
    }
    const mismatch = typeMismatch(definition, input.value);
    if (mismatch) {
      details.push({
        field: `attributes.${input.key}`,
        code: 'ATTRIBUTE_TYPE_MISMATCH',
        message: mismatch,
      });
    }
  }

  for (const definition of definitions) {
    if (definition.is_required && !provided.has(definition.key)) {
      missing.push(`attributes.${definition.key}`);
    }
  }

  if (missing.length > 0) throw httpErrors.missingRequiredAttribute(missing);
  if (details.some((detail) => detail.code === 'ATTRIBUTE_TYPE_MISMATCH')) {
    throw httpErrors.attributeTypeMismatch(details);
  }
  if (details.length > 0) throw validation(details, 'Invalid attribute input.');

  return definitions
    .filter((definition) => provided.has(definition.key))
    .map((definition) => ({
      definition,
      value: inputs.find((input) => input.key === definition.key)!.value,
    }))
    .sort((a, b) => a.definition.sort_order - b.definition.sort_order);
}

/** Assembles `{key, value, unit}` views (domain §6) for one product. */
async function loadAttributes(productId: string): Promise<ProductAttributeValue[]> {
  const rows = await ProductAttribute.find({ product_id: productId });
  if (rows.length === 0) return [];
  const definitions = await AttributeDefinition.find({
    _id: { $in: rows.map((row) => row.attribute_definition_id) },
  });
  const byId = new Map(definitions.map((definition) => [definition._id, definition]));

  const views: ProductAttributeValue[] = [];
  for (const row of rows) {
    const definition = byId.get(row.attribute_definition_id);
    if (!definition) continue; // dangling reference tolerated (ADR-013)
    const value =
      definition.data_type === 'text'
        ? row.value_text
        : definition.data_type === 'number'
          ? row.value_number
          : definition.data_type === 'boolean'
            ? row.value_boolean
            : row.value_enum;
    if (value === null || value === undefined) continue;
    views.push({ key: definition.key, value, unit: definition.unit });
  }
  return views.sort((a, b) => {
    const left =
      definitions.find((definition) => definition.key === a.key)?.sort_order ?? 0;
    const right =
      definitions.find((definition) => definition.key === b.key)?.sort_order ?? 0;
    return left - right || a.key.localeCompare(b.key);
  });
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function toSummary(product: ProductRecord, categorySlug: string): ProductSummary {
  return {
    id: product._id,
    seller_id: product.seller_id,
    category_id: product.category_id,
    category_slug: categorySlug,
    title: product.title,
    description: product.description,
    condition: product.condition,
    price: { amount_minor: product.price_minor, currency: product.currency },
    stock: product.stock_available,
    status: product.status,
    images: product.images,
    created_at: product.created_at.toISOString(),
    updated_at: product.updated_at.toISOString(),
    archived_at: product.archived_at ? product.archived_at.toISOString() : null,
  };
}

async function categorySlugMap(): Promise<Map<string, string>> {
  const categories = await Category.find().select('slug');
  return new Map(categories.map((category) => [category._id, category.slug]));
}

// ---------------------------------------------------------------------------
// Listing & reads
// ---------------------------------------------------------------------------

export interface ListProductsResult {
  items: ProductSummary[];
  page: PageMeta;
}

/**
 * Public listing with visibility (FR-PROD-03, OQ-16):
 * - admins see every non-deleted product, any status;
 * - a seller scoping `seller_id` to their own profile sees their full queue;
 * - everyone else sees `active` products of approved sellers only, and an
 *   explicit non-`active` status filter is denied (403).
 */
export async function listProducts(
  params: ListProductsParams,
  actor: Actor | null,
): Promise<ListProductsResult> {
  const admin = isAdmin(actor);
  const ownScope =
    actor !== null &&
    actor.sellerProfileId !== null &&
    params.seller_id === actor.sellerProfileId;

  const filter: Record<string, unknown> = { deleted_at: null };

  if (admin) {
    if (params.status) filter.status = params.status;
  } else if (params.status && params.status !== 'active') {
    if (!ownScope) {
      throw httpErrors.forbidden('Only active products are visible with this filter.');
    }
    filter.status = params.status;
  } else if (!ownScope) {
    filter.status = 'active';
  }

  if (params.seller_id) {
    // OQ-16: an explicit seller filter must not bypass the approved-only
    // rule — non-admins only ever see an approved seller's products.
    if (!admin && !ownScope && !(await getPublicProfile(params.seller_id))) {
      return { items: [], page: pageMeta(params.limit, params.offset, 0) };
    }
    filter.seller_id = params.seller_id;
  } else if (!admin && !ownScope) {
    // OQ-16: hide products of non-approved sellers from public views. The
    // list is bounded to non-approved profiles (pending sellers own no
    // products; suspended ones are rare) — revisit with Phase 3 perf work.
    const hidden = await getHiddenSellerProfileIds();
    if (hidden.length > 0) filter.seller_id = { $nin: hidden };
  }

  if (params.category) {
    const category = await Category.findOne({ slug: params.category }).select('_id');
    if (!category) {
      return { items: [], page: pageMeta(params.limit, params.offset, 0) };
    }
    filter.category_id = category._id;
  }

  const priceRange: Record<string, number> = {};
  if (params.min_price !== undefined) priceRange.$gte = params.min_price;
  if (params.max_price !== undefined) priceRange.$lte = params.max_price;
  if (Object.keys(priceRange).length > 0) filter.price_minor = priceRange;

  const sort: Record<string, 1 | -1> =
    params.sort === 'price_asc'
      ? { price_minor: 1, _id: -1 }
      : params.sort === 'price_desc'
        ? { price_minor: -1, _id: -1 }
        : { created_at: -1, _id: -1 }; // created_desc; `relevance` needs q (Phase 3)

  const [records, total, slugs] = await Promise.all([
    Product.find(filter).sort(sort).skip(params.offset).limit(params.limit),
    Product.countDocuments(filter),
    categorySlugMap(),
  ]);

  return {
    items: records.map((record) =>
      toSummary(record, slugs.get(record.category_id) ?? ''),
    ),
    page: pageMeta(params.limit, params.offset, total),
  };
}

/**
 * Detail read (FR-PROD-02/03): non-owners get `active` products of
 * approved sellers only, everything else is `404` (visibility is hidden,
 * not forbidden). Owner/admin see any state plus moderation history.
 */
export async function getProductDetail(
  productId: string,
  actor: Actor | null,
): Promise<ProductDetail> {
  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');

  const admin = isAdmin(actor);
  const owner = isOwner(product, actor);

  if (!admin && !owner) {
    if (product.status !== 'active') throw httpErrors.notFound('Product');
    if (product.seller_id !== null) {
      // Public seller page already resolves approved-only (sellers module).
      const profile = await getPublicProfile(product.seller_id);
      if (!profile) throw httpErrors.notFound('Product');
    }
  }

  const [attributes, slugs] = await Promise.all([
    loadAttributes(product._id),
    categorySlugMap(),
  ]);

  const detail: ProductDetail = {
    ...toSummary(product, slugs.get(product.category_id) ?? ''),
    attributes,
  };
  if (admin || owner) {
    detail.moderation_history = product.moderation_history.map(
      (event: ModerationEventRecord) => ({
        action: event.action,
        actor_user_id: event.actor_user_id,
        reason: event.reason,
        created_at: event.created_at.toISOString(),
      }),
    );
  }
  return detail;
}

// ---------------------------------------------------------------------------
// Create & update (FR-CAT-03..06)
// ---------------------------------------------------------------------------

async function requireCategory(slug: string): Promise<{ _id: string }> {
  const category = await Category.findOne({ slug }).select('_id');
  if (!category) {
    throw validation([
      { field: 'category_slug', code: 'UNKNOWN_CATEGORY', message: 'Unknown category.' },
    ]);
  }
  return category;
}

function assertAttributeCount(inputs: AttributeInput[] | undefined): void {
  if (inputs && inputs.length > MAX_ATTRIBUTES) {
    throw httpErrors.payloadTooLarge();
  }
}

export async function createProduct(
  actor: Actor,
  input: CreateProductInput,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  assertWritable(actor);
  const currency = resolveCurrency(input.currency);
  const category = await requireCategory(input.category_slug);
  assertAttributeCount(input.attributes);

  // `seller_id` names a seller profile and is admin-only (never trusted).
  let sellerId: string | null;
  if (input.seller_id !== undefined) {
    if (!isAdmin(actor)) throw httpErrors.forbidden('seller_id is admin-only.');
    const profile = await getPublicProfile(input.seller_id);
    if (!profile) {
      throw httpErrors.stateConflict('Target seller does not exist or is not approved.');
    }
    sellerId = input.seller_id;
  } else if (isAdmin(actor)) {
    sellerId = null; // first-party catalog (domain §5.8)
  } else {
    sellerId = actor.sellerProfileId;
    if (!sellerId) throw httpErrors.sellerNotApproved();
  }

  const validated = await validateAttributes(category._id, input.attributes ?? []);

  const product = await withTransaction(async (session) => {
    const [created] = await Product.create(
      [
        {
          seller_id: sellerId,
          category_id: category._id,
          title: input.title,
          description: input.description,
          condition: input.condition,
          price_minor: input.price_minor,
          currency,
          stock_available: input.stock,
          status: 'draft',
          images: input.images ?? [],
          moderation_history: [],
          archived_at: null,
          deleted_at: null,
        },
      ],
      { session },
    );
    if (validated.length > 0) {
      // `ordered: true` is required by Mongoose for multi-document create()
      // inside a session; attribute rows insert in definition order.
      await ProductAttribute.create(
        validated.map((attribute) => ({
          product_id: created._id,
          ...valueRow(attribute.definition, attribute.value),
        })),
        { session, ordered: true },
      );
    }
    return created as ProductRecord;
  });

  await recordAudit({
    actorUserId: actor.userId,
    action: 'product.created',
    targetType: 'product',
    targetId: product._id,
    requestId: ctx.requestId,
    payload: { category_slug: input.category_slug, seller_id: sellerId },
  });

  return {
    ...toSummary(product, input.category_slug),
    attributes: validated.map((attribute) => ({
      key: attribute.definition.key,
      value: attribute.value,
      unit: attribute.definition.unit,
    })),
    moderation_history: [],
  };
}

/**
 * FR-CAT-05: a category change revalidates the whole attribute set against
 * the target category and rewrites every row in the same transaction.
 * Domain §4.1: editing an `inactive` product moves it back to `draft`.
 */
export async function updateProduct(
  productId: string,
  actor: Actor,
  patch: UpdateProductInput,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');
  assertWritable(actor);
  assertCanManage(product, actor);

  if (product.status === 'archived') {
    throw new AppError(
      422,
      'ILLEGAL_STATE_TRANSITION',
      'Archived products cannot be edited; restore it first.',
    );
  }

  const currency =
    patch.currency !== undefined ? resolveCurrency(patch.currency) : product.currency;
  assertAttributeCount(patch.attributes);

  let categoryId = product.category_id;
  if (patch.category_slug !== undefined) {
    const category = await requireCategory(patch.category_slug);
    categoryId = category._id;
  }

  const categoryChanged = categoryId !== product.category_id;
  let validated: ValidatedAttribute[] | null = null;
  if (patch.attributes !== undefined || categoryChanged) {
    let inputs: AttributeInput[];
    if (patch.attributes !== undefined) {
      inputs = patch.attributes;
    } else {
      // Category changed without a new set: revalidate the existing values
      // against the target category (FR-CAT-05).
      inputs = (await loadAttributes(product._id)).map(({ key, value }) => ({
        key,
        value,
      }));
    }
    validated = await validateAttributes(categoryId, inputs);
  }

  const previousStatus = product.status;
  await withTransaction(async (session) => {
    if (patch.title !== undefined) product.title = patch.title;
    if (patch.description !== undefined) product.description = patch.description;
    if (patch.condition !== undefined) product.condition = patch.condition;
    if (patch.price_minor !== undefined) product.price_minor = patch.price_minor;
    if (patch.stock !== undefined) product.stock_available = patch.stock;
    if (patch.images !== undefined) product.images = patch.images;
    product.currency = currency;
    product.category_id = categoryId;

    if (validated) {
      await ProductAttribute.deleteMany({ product_id: product._id }, { session });
      if (validated.length > 0) {
        await ProductAttribute.create(
          validated.map((attribute) => ({
            product_id: product._id,
            ...valueRow(attribute.definition, attribute.value),
          })),
          { session, ordered: true },
        );
      }
    }

    // Domain §4.1 "edit" arrow (OQ-30): an inactive product re-enters the
    // pipeline as draft and must be submitted again.
    if (product.status === 'inactive') product.status = 'draft';

    await product.save({ session });
  });

  await recordAudit({
    actorUserId: actor.userId,
    action: 'product.updated',
    targetType: 'product',
    targetId: product._id,
    requestId: ctx.requestId,
    payload: {
      fields: Object.keys(patch),
      ...(categoryChanged ? { category_changed: true } : {}),
      ...(previousStatus !== product.status ? { status: product.status } : {}),
    },
  });

  const slugs = await categorySlugMap();
  return {
    ...toSummary(product, slugs.get(product.category_id) ?? ''),
    attributes: await loadAttributes(product._id),
    moderation_history: product.moderation_history.map(
      (event: ModerationEventRecord) => ({
        action: event.action,
        actor_user_id: event.actor_user_id,
        reason: event.reason,
        created_at: event.created_at.toISOString(),
      }),
    ),
  };
}

// ---------------------------------------------------------------------------
// Lifecycle (FR-PROD-01..05) — docs/domain.md §4.1, OQ-30
// ---------------------------------------------------------------------------

/** A product row plus the document methods (`save`) used by transitions. */
type ProductDoc = HydratedDocument<ProductRecord>;

async function loadManageable(productId: string, actor: Actor): Promise<ProductDoc> {
  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');
  assertWritable(actor);
  assertCanManage(product, actor);
  return product;
}

function applyTransition(product: ProductRecord, to: ProductStatus): void {
  if (product.status === to || !isLegalTransition(product.status, to)) {
    throw httpErrors.illegalTransition(product.status, to);
  }
}

async function transitionTo(
  product: ProductDoc,
  to: ProductStatus,
  actor: Actor,
  ctx: RequestCtx,
  auditAction: string,
  history?: { action: 'submitted' | 'approved' | 'rejected'; reason: string | null },
  extra: Record<string, unknown> = {},
): Promise<void> {
  applyTransition(product, to);
  if (history) {
    product.moderation_history.push({
      ...history,
      actor_user_id: actor.userId,
      created_at: new Date(),
    });
  }
  product.status = to;
  if (to === 'archived') product.archived_at = new Date();
  if (to === 'inactive') product.archived_at = null;
  await product.save();
  await recordAudit({
    actorUserId: actor.userId,
    action: auditAction,
    targetType: 'product',
    targetId: product._id,
    requestId: ctx.requestId,
    payload: extra,
  });
}

/** `draft → pending_review`; requires an approved seller (route guard). */
export async function submitProduct(
  productId: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  const product = await loadManageable(productId, actor);
  await transitionTo(product, 'pending_review', actor, ctx, 'product.submitted', {
    action: 'submitted',
    reason: null,
  });
  return detailOf(product);
}

/** Admin-only: `pending_review → active` (FR-PROD-04). */
export async function approveProduct(
  productId: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  if (!isAdmin(actor)) throw httpErrors.forbidden();
  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');
  await transitionTo(product, 'active', actor, ctx, 'product.approved', {
    action: 'approved',
    reason: null,
  });
  return detailOf(product);
}

/** Admin-only: `pending_review → draft` with a reason ≥10 chars (FR-PROD-04). */
export async function rejectProduct(
  productId: string,
  actor: Actor,
  reason: string | undefined,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  if (!isAdmin(actor)) throw httpErrors.forbidden();
  const trimmed = (reason ?? '').trim();
  if (trimmed.length < 10) throw httpErrors.reasonTooShort();

  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');
  await transitionTo(
    product,
    'draft',
    actor,
    ctx,
    'product.rejected',
    { action: 'rejected', reason: trimmed },
    { reason: trimmed },
  );
  return detailOf(product);
}

/** Owner/admin: `active → inactive` (delist). */
export async function deactivateProduct(
  productId: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  const product = await loadManageable(productId, actor);
  await transitionTo(product, 'inactive', actor, ctx, 'product.deactivated');
  return detailOf(product);
}

/** Owner/admin: `inactive → archived` (FR-PROD-05). */
export async function archiveProduct(
  productId: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  const product = await loadManageable(productId, actor);
  await transitionTo(product, 'archived', actor, ctx, 'product.archived');
  return detailOf(product);
}

/** Admin-only escape hatch: `archived → inactive` (domain §4.1, OQ-30). */
export async function restoreProduct(
  productId: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<ProductDetail> {
  if (!isAdmin(actor)) throw httpErrors.forbidden();
  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');
  await transitionTo(product, 'inactive', actor, ctx, 'product.restored');
  return detailOf(product);
}

/**
 * FR-PROD-06: soft delete by an admin, `409 PRODUCT_HAS_ORDERS` when order
 * lines reference the product. Order lines exist only from Phase 4 (OQ-31) —
 * the orders module registers `OrderLine`, and this guard consults it the
 * moment it appears; until then no product can be referenced by an order.
 */
export async function softDeleteProduct(
  productId: string,
  actor: Actor,
  ctx: RequestCtx,
): Promise<void> {
  if (!isAdmin(actor)) throw httpErrors.forbidden();
  const product = await Product.findOne({ _id: productId, deleted_at: null });
  if (!product) throw httpErrors.notFound('Product');

  const orderLineModel = mongoose.connection.models.OrderLine;
  if (orderLineModel && (await orderLineModel.exists({ product_id: product._id }))) {
    throw httpErrors.productHasOrders();
  }

  product.deleted_at = new Date();
  await product.save();
  await recordAudit({
    actorUserId: actor.userId,
    action: 'product.deleted',
    targetType: 'product',
    targetId: product._id,
    requestId: ctx.requestId,
  });
}

async function detailOf(product: ProductRecord): Promise<ProductDetail> {
  const [attributes, slugs] = await Promise.all([
    loadAttributes(product._id),
    categorySlugMap(),
  ]);
  return {
    ...toSummary(product, slugs.get(product.category_id) ?? ''),
    attributes,
    moderation_history: product.moderation_history.map(
      (event: ModerationEventRecord) => ({
        action: event.action,
        actor_user_id: event.actor_user_id,
        reason: event.reason,
        created_at: event.created_at.toISOString(),
      }),
    ),
  };
}
