import type { AttributeDataType, CategoryStatus } from './category.model';
import type { ProductCondition, ProductStatus } from './product.model';

/** Money as integer minor units (NFR-DATA-01, docs/api.md §1.3). */
export interface MoneyView {
  amount_minor: number;
  currency: string;
}

/** `{key, value, unit}` — docs/domain.md §6 note. */
export interface ProductAttributeValue {
  key: string;
  value: string | number | boolean;
  unit: string | null;
}

export interface ModerationEventView {
  action: 'submitted' | 'approved' | 'rejected';
  actor_user_id: string;
  reason: string | null;
  created_at: string;
}

/** Core fields returned by list endpoints (FR-CAT-06). */
export interface ProductSummary {
  id: string;
  seller_id: string | null;
  category_id: string;
  category_slug: string;
  title: string;
  description: string;
  condition: ProductCondition;
  price: MoneyView;
  stock: number;
  status: ProductStatus;
  images: string[];
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

/** Detail view: adds typed attributes; moderation history for owner/admin. */
export interface ProductDetail extends ProductSummary {
  attributes: ProductAttributeValue[];
  moderation_history?: ModerationEventView[];
}

export interface ListProductsParams {
  category?: string;
  seller_id?: string;
  status?: ProductStatus;
  min_price?: number;
  max_price?: number;
  sort?: 'price_asc' | 'price_desc' | 'created_desc' | 'relevance';
  limit: number;
  offset: number;
}

export interface CreateProductInput {
  category_slug: string;
  title: string;
  description: string;
  condition: ProductCondition;
  price_minor: number;
  currency?: string;
  stock: number;
  images?: string[];
  attributes?: Array<{ key: string; value: string | number | boolean }>;
  seller_id?: string;
}

export interface UpdateProductInput {
  category_slug?: string;
  title?: string;
  description?: string;
  condition?: ProductCondition;
  price_minor?: number;
  currency?: string;
  stock?: number;
  images?: string[];
  attributes?: Array<{ key: string; value: string | number | boolean }>;
}

export interface RequestCtx {
  requestId: string;
}

export type { AttributeDataType, CategoryStatus, ProductCondition, ProductStatus };
