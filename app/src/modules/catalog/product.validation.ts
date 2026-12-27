import { z } from 'zod';

import { keySchema, slugSchema } from './category.validation';

/**
 * Boundary schemas for products (docs/api.md §3.5, NFR-SEC-04).
 * Core limits come straight from the documented core validation:
 * title 3–120, description 10–5000, price_minor 0–1e9, stock 0–1e6.
 */

/** Single-currency MVP: only EUR is accepted (OQ-07, resolved 2026-12-27). */
const currencySchema = z.literal('EUR', {
  invalid_type_error: "Only 'EUR' is supported in the MVP (OQ-07).",
});

const productStatuses = [
  'draft',
  'pending_review',
  'active',
  'inactive',
  'archived',
] as const;

/** Attribute values arrive untyped; the definition decides the real type. */
const attributeValueSchema = z.union([
  z.string(),
  z.number().refine(Number.isFinite, { message: 'Must be a finite number.' }),
  z.boolean(),
]);

const attributeInputSchema = z.object({
  key: keySchema,
  value: attributeValueSchema,
});

const coreFields = {
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(5000),
  condition: z.enum(['new', 'refurbished', 'used']),
  price_minor: z.number().int().min(0).max(1_000_000_000),
  currency: currencySchema.optional(),
  stock: z.number().int().min(0).max(1_000_000),
  images: z
    .array(
      z
        .string()
        .url()
        .max(500)
        .refine((value) => /^https?:\/\//i.test(value), {
          message: 'Only http(s) image URLs are accepted.',
        }),
    )
    .max(5)
    .optional(),
  // Full set replacement (documented in api.md §3.5); ≤50 per api.md §2.
  attributes: z.array(attributeInputSchema).optional(),
};

export const createProductSchema = z.object({
  category_slug: slugSchema,
  ...coreFields,
  /** Admin-only: target seller's profile id; omitted = first-party (domain §5.8). */
  seller_id: z.string().min(1).max(100).optional(),
});

/**
 * PATCH is a partial update (api.md §3.5): every core field is optional,
 * but at least one field must be present (refine below).
 */
export const updateProductSchema = z
  .object({
    category_slug: slugSchema.optional(),
    title: coreFields.title.optional(),
    description: coreFields.description.optional(),
    condition: coreFields.condition.optional(),
    price_minor: coreFields.price_minor.optional(),
    currency: coreFields.currency,
    stock: coreFields.stock.optional(),
    images: coreFields.images,
    attributes: coreFields.attributes,
  })
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'Provide at least one field to update.',
  });

/** Documented sort allow-list — api.md §1.2 (invalid → 400 INVALID_SORT). */
export const SORT_OPTIONS = [
  'price_asc',
  'price_desc',
  'created_desc',
  'relevance',
] as const;

export const listProductsQuerySchema = z.object({
  category: slugSchema.optional(),
  seller_id: z.string().min(1).max(100).optional(),
  status: z.enum(productStatuses).optional(),
  min_price: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  max_price: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  sort: z.enum(SORT_OPTIONS).optional(),
});

/**
 * `reason` ≥10 chars is enforced in the service as `422 REASON_TOO_SHORT`
 * so a missing and a too-short reason share one documented error code.
 */
export const rejectProductSchema = z.object({
  reason: z.string().trim().max(1000).optional(),
});

/** Query params this endpoint understands; anything else → 400 UNKNOWN_FILTER. */
export const LIST_QUERY_KEYS = new Set([
  'category',
  'seller_id',
  'status',
  'min_price',
  'max_price',
  'sort',
  'limit',
  'offset',
]);
