import { Schema, model, models } from 'mongoose';

import { newId } from '../../shared/ids';

export type ProductStatus =
  'draft' | 'pending_review' | 'active' | 'inactive' | 'archived';
export type ProductCondition = 'new' | 'refurbished' | 'used';

/**
 * Legal state machine (docs/domain.md §4.1 + docs/api.md §3.5, OQ-30).
 * `inactive → draft` is the diagram's "edit" arrow; `archived → inactive`
 * is the documented admin restore. Anything else → 422 ILLEGAL_STATE_TRANSITION.
 */
export const PRODUCT_TRANSITIONS: Record<ProductStatus, readonly ProductStatus[]> = {
  draft: ['pending_review'],
  pending_review: ['active', 'draft'],
  active: ['inactive'],
  inactive: ['archived', 'draft'],
  archived: ['inactive'],
};

export const isLegalTransition = (from: ProductStatus, to: ProductStatus): boolean =>
  PRODUCT_TRANSITIONS[from].includes(to);

export interface ModerationEventRecord {
  action: 'submitted' | 'approved' | 'rejected';
  actor_user_id: string;
  reason: string | null;
  created_at: Date;
}

export interface ProductRecord {
  _id: string;
  /** SellerProfile id; null = first-party catalog managed by admins (domain §5.8). */
  seller_id: string | null;
  category_id: string;
  title: string;
  description: string;
  condition: ProductCondition;
  price_minor: number;
  /** Single-currency MVP: always `EUR` (OQ-07, resolved 2026-12-27). */
  currency: string;
  stock_available: number;
  status: ProductStatus;
  images: string[];
  /** Owner/admin-visible moderation trail (docs/api.md §3.5). */
  moderation_history: ModerationEventRecord[];
  archived_at: Date | null;
  /** Soft delete (FR-PROD-06): excluded from every read path, never hard-deleted. */
  deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const moderationEventSchema = new Schema<ModerationEventRecord>(
  {
    action: {
      type: String,
      enum: ['submitted', 'approved', 'rejected'],
      required: true,
    },
    actor_user_id: { type: String, required: true },
    reason: { type: String, default: null },
    created_at: { type: Date, required: true },
  },
  { _id: false },
);

/**
 * Shared product core (FR-CAT-06) regardless of category. Attribute values
 * live in `product_attributes` (domain §2) and are rewritten whenever the
 * category changes (FR-CAT-05) — always inside a transaction.
 */
const productSchema = new Schema<ProductRecord>(
  {
    _id: { type: String, required: true, default: () => newId() },
    seller_id: { type: String, default: null },
    category_id: { type: String, required: true },
    title: { type: String, required: true },
    description: { type: String, required: true },
    condition: {
      type: String,
      enum: ['new', 'refurbished', 'used'],
      required: true,
    },
    price_minor: { type: Number, required: true },
    currency: { type: String, required: true },
    stock_available: { type: Number, required: true },
    status: {
      type: String,
      enum: ['draft', 'pending_review', 'active', 'inactive', 'archived'],
      required: true,
      default: 'draft',
    },
    images: { type: [String], default: [] },
    moderation_history: { type: [moderationEventSchema], default: [] },
    archived_at: { type: Date, default: null },
    deleted_at: { type: Date, default: null },
  },
  {
    collection: 'products',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
);

// Public listing: status + soft-delete filter sorted by recency.
productSchema.index({ status: 1, deleted_at: 1, created_at: -1 });
// Seller management queue and per-seller public pages.
productSchema.index({ seller_id: 1, status: 1, created_at: -1 });
// Category browsing (Phase 3 filters build on this).
productSchema.index({ category_id: 1, status: 1, created_at: -1 });
// Price range filters (Phase 3).
productSchema.index({ price_minor: 1 });
// Text search (ADR-008: MongoDB `$text`; title outranks description).
productSchema.index(
  { title: 'text', description: 'text' },
  { weights: { title: 2, description: 1 }, name: 'product_text_search' },
);

export const Product = models.Product ?? model<ProductRecord>('Product', productSchema);

export interface ProductAttributeRecord {
  _id: string;
  product_id: string;
  attribute_definition_id: string;
  /** Exactly one of the four value columns is set, matching `data_type`. */
  value_text: string | null;
  value_number: number | null;
  value_boolean: boolean | null;
  value_enum: string | null;
  created_at: Date;
  updated_at: Date;
}

/**
 * One attribute value of one product (domain §2). Rows are deleted and
 * rewritten inside the same transaction whenever the product's category
 * changes (FR-CAT-05, NFR-DATA-03 — no orphan values).
 */
const productAttributeSchema = new Schema<ProductAttributeRecord>(
  {
    _id: { type: String, required: true, default: () => newId() },
    product_id: { type: String, required: true },
    attribute_definition_id: { type: String, required: true },
    value_text: { type: String, default: null },
    value_number: { type: Number, default: null },
    value_boolean: { type: Boolean, default: null },
    value_enum: { type: String, default: null },
  },
  {
    collection: 'product_attributes',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
);

productAttributeSchema.index({ product_id: 1 });
// One value per definition per product (integrity guard, NFR-DATA-03).
productAttributeSchema.index(
  { product_id: 1, attribute_definition_id: 1 },
  { unique: true },
);
// Attribute filters (Phase 3) resolve values per definition.
productAttributeSchema.index({ attribute_definition_id: 1, value_text: 1 });
productAttributeSchema.index({ attribute_definition_id: 1, value_number: 1 });

export const ProductAttribute =
  models.ProductAttribute ??
  model<ProductAttributeRecord>('ProductAttribute', productAttributeSchema);
