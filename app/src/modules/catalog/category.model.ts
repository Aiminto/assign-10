import { Schema, model, models } from 'mongoose';

import { newId } from '../../shared/ids';

export type CategoryStatus = 'active' | 'inactive';
export type AttributeDataType = 'text' | 'number' | 'boolean' | 'enum';

export interface CategoryRecord {
  _id: string;
  slug: string;
  name: string;
  sort_order: number;
  status: CategoryStatus;
  created_at: Date;
  updated_at: Date;
}

/**
 * One of six top-level categories (docs/domain.md §2). Slugs are the public
 * identifier used in API paths and filters (FR-CAT-01).
 *
 * NOTE (open question, OQ-29): the docs fix `status` as a field but never
 * enumerate its values; `active`/`inactive` is the recorded assumption.
 */
const categorySchema = new Schema<CategoryRecord>(
  {
    _id: { type: String, required: true, default: () => newId() },
    slug: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    sort_order: { type: Number, required: true },
    status: { type: String, enum: ['active', 'inactive'], default: 'active' },
  },
  {
    collection: 'categories',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
);

categorySchema.index({ sort_order: 1 });

export const Category =
  models.Category ?? model<CategoryRecord>('Category', categorySchema);

export interface AttributeDefinitionRecord {
  _id: string;
  category_id: string;
  key: string;
  label: string;
  data_type: AttributeDataType;
  unit: string | null;
  is_required: boolean;
  is_filterable: boolean;
  enum_values: string[] | null;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

/**
 * Typed, category-scoped attribute definitions — attributes are data, not
 * schema (ADR-002): admins add them without a deploy (FR-ADMIN-02).
 */
const attributeDefinitionSchema = new Schema<AttributeDefinitionRecord>(
  {
    _id: { type: String, required: true, default: () => newId() },
    category_id: { type: String, required: true },
    key: { type: String, required: true },
    label: { type: String, required: true },
    data_type: {
      type: String,
      enum: ['text', 'number', 'boolean', 'enum'],
      required: true,
    },
    unit: { type: String, default: null },
    is_required: { type: Boolean, required: true },
    is_filterable: { type: Boolean, required: true },
    enum_values: { type: [String], default: null },
    sort_order: { type: Number, default: 0 },
  },
  {
    collection: 'attribute_definitions',
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
);

// key is unique per category (docs/api.md §3.4).
attributeDefinitionSchema.index({ category_id: 1, key: 1 }, { unique: true });
attributeDefinitionSchema.index({ category_id: 1, sort_order: 1 });

export const AttributeDefinition =
  models.AttributeDefinition ??
  model<AttributeDefinitionRecord>('AttributeDefinition', attributeDefinitionSchema);
