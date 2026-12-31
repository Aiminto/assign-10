import { recordAudit } from '../../shared/audit';
import { httpErrors } from '../../shared/errors';
import { AttributeDefinition, Category } from './category.model';
import type {
  AttributeDefinitionRecord,
  AttributeDefinitionView,
  CategoryRecord,
  CategoryView,
  RequestCtx,
} from './category.types';
import { ProductAttribute } from './product.model';

/** Mongo duplicate-key violation on a unique index (slug / key uniqueness). */
const isDuplicateKey = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  (error as { code?: unknown }).code === 11000;

const toAttributeView = (record: AttributeDefinitionRecord): AttributeDefinitionView => ({
  id: record._id,
  key: record.key,
  label: record.label,
  data_type: record.data_type,
  unit: record.unit,
  is_required: record.is_required,
  is_filterable: record.is_filterable,
  enum_values: record.enum_values,
  sort_order: record.sort_order,
});

function buildViews(
  categories: CategoryRecord[],
  attributes: AttributeDefinitionRecord[],
): CategoryView[] {
  const byCategory = new Map<string, AttributeDefinitionView[]>();
  for (const record of attributes) {
    const list = byCategory.get(record.category_id) ?? [];
    list.push(toAttributeView(record));
    byCategory.set(record.category_id, list);
  }
  return categories.map((category) => ({
    id: category._id,
    slug: category.slug,
    name: category.name,
    sort_order: category.sort_order,
    status: category.status,
    attributes: byCategory.get(category._id) ?? [],
  }));
}

/** FR-CAT-01/02: ordered categories, each with its typed definitions. */
export async function listCategories(): Promise<CategoryView[]> {
  const [categories, attributes] = await Promise.all([
    Category.find().sort({ sort_order: 1, _id: 1 }),
    AttributeDefinition.find().sort({ sort_order: 1, _id: 1 }),
  ]);
  return buildViews(categories, attributes);
}

export async function getCategoryBySlug(slug: string): Promise<CategoryView | null> {
  const category = await Category.findOne({ slug });
  if (!category) return null;
  const attributes = await AttributeDefinition.find({ category_id: category._id }).sort({
    sort_order: 1,
    _id: 1,
  });
  return buildViews([category], attributes)[0] ?? null;
}

export interface CategoryCreateInput {
  slug: string;
  name: string;
  sort_order: number;
}

export async function adminCreateCategory(
  input: CategoryCreateInput,
  actorUserId: string,
  ctx: RequestCtx,
): Promise<CategoryView> {
  const existing = await Category.findOne({ slug: input.slug }).select('_id');
  if (existing) {
    throw httpErrors.stateConflict(`Category slug '${input.slug}' already exists.`);
  }

  let record: CategoryRecord;
  try {
    record = (await Category.create({
      slug: input.slug,
      name: input.name,
      sort_order: input.sort_order,
      status: 'active',
    })) as CategoryRecord;
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw httpErrors.stateConflict(`Category slug '${input.slug}' already exists.`);
    }
    throw error;
  }

  await recordAudit({
    actorUserId,
    action: 'category.created',
    targetType: 'category',
    targetId: record._id,
    requestId: ctx.requestId,
    payload: { slug: record.slug },
  });
  return {
    id: record._id,
    slug: record.slug,
    name: record.name,
    sort_order: record.sort_order,
    status: record.status,
    attributes: [],
  };
}

export interface CategoryPatch {
  name?: string;
  sort_order?: number;
  status?: 'active' | 'inactive';
}

export async function adminUpdateCategory(
  categoryId: string,
  patch: CategoryPatch,
  actorUserId: string,
  ctx: RequestCtx,
): Promise<CategoryView> {
  const record = await Category.findById(categoryId);
  if (!record) throw httpErrors.notFound('Category');

  if (patch.name !== undefined) record.name = patch.name;
  if (patch.sort_order !== undefined) record.sort_order = patch.sort_order;
  if (patch.status !== undefined) record.status = patch.status;
  await record.save();

  await recordAudit({
    actorUserId,
    action: 'category.updated',
    targetType: 'category',
    targetId: record._id,
    requestId: ctx.requestId,
    payload: { fields: Object.keys(patch) },
  });

  const attributes = await AttributeDefinition.find({ category_id: record._id }).sort({
    sort_order: 1,
    _id: 1,
  });
  return buildViews([record], attributes)[0];
}

export interface AttributeCreateInput {
  key: string;
  label: string;
  data_type: 'text' | 'number' | 'boolean' | 'enum';
  unit?: string;
  is_required: boolean;
  is_filterable: boolean;
  enum_values?: string[];
  sort_order?: number;
}

/** FR-ADMIN-02 / FR-CAT-02: admins define typed attributes per category. */
export async function adminCreateAttribute(
  categoryId: string,
  input: AttributeCreateInput,
  actorUserId: string,
  ctx: RequestCtx,
): Promise<AttributeDefinitionView> {
  const category = await Category.findById(categoryId).select('_id');
  if (!category) throw httpErrors.notFound('Category');

  const existing = await AttributeDefinition.findOne({
    category_id: categoryId,
    key: input.key,
  }).select('_id');
  if (existing) {
    throw httpErrors.stateConflict(
      `Attribute key '${input.key}' already exists in this category.`,
    );
  }

  let record: AttributeDefinitionRecord;
  try {
    record = (await AttributeDefinition.create({
      category_id: categoryId,
      key: input.key,
      label: input.label,
      data_type: input.data_type,
      unit: input.unit ?? null,
      is_required: input.is_required,
      is_filterable: input.is_filterable,
      enum_values: input.data_type === 'enum' ? (input.enum_values ?? []) : null,
      sort_order: input.sort_order ?? 0,
    })) as AttributeDefinitionRecord;
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw httpErrors.stateConflict(
        `Attribute key '${input.key}' already exists in this category.`,
      );
    }
    throw error;
  }

  await recordAudit({
    actorUserId,
    action: 'attribute.created',
    targetType: 'attribute_definition',
    targetId: record._id,
    requestId: ctx.requestId,
    payload: { category_id: categoryId, key: record.key },
  });
  return toAttributeView(record);
}

export interface AttributePatch {
  key?: string;
  label?: string;
  data_type?: 'text' | 'number' | 'boolean' | 'enum';
  unit?: string;
  is_required?: boolean;
  is_filterable?: boolean;
  enum_values?: string[];
  sort_order?: number;
}

/**
 * api.md §3.4: changing `data_type` is allowed only while no product uses
 * the attribute — existing values would otherwise become typeless.
 */
export async function adminUpdateAttribute(
  attributeId: string,
  patch: AttributePatch,
  actorUserId: string,
  ctx: RequestCtx,
): Promise<AttributeDefinitionView> {
  const record = await AttributeDefinition.findById(attributeId);
  if (!record) throw httpErrors.notFound('Attribute definition');

  if (patch.data_type !== undefined && patch.data_type !== record.data_type) {
    const used = await ProductAttribute.exists({
      attribute_definition_id: attributeId,
    });
    if (used) {
      throw httpErrors.stateConflict(
        'Cannot change data_type: existing products already use this attribute.',
      );
    }
  }

  if (patch.key !== undefined) record.key = patch.key;
  if (patch.label !== undefined) record.label = patch.label;
  if (patch.unit !== undefined) record.unit = patch.unit;
  if (patch.is_required !== undefined) record.is_required = patch.is_required;
  if (patch.is_filterable !== undefined) record.is_filterable = patch.is_filterable;
  if (patch.sort_order !== undefined) record.sort_order = patch.sort_order;

  if (patch.data_type !== undefined) {
    record.data_type = patch.data_type;
    if (patch.data_type === 'enum') {
      const enumValues = patch.enum_values ?? record.enum_values ?? [];
      if (enumValues.length < 2) {
        throw httpErrors.validation([
          {
            field: 'enum_values',
            code: 'INVALID_ENUM_VALUES',
            message: 'enum_values needs at least 2 entries when data_type=enum.',
          },
        ]);
      }
      record.enum_values = enumValues;
    } else {
      // Dropping `enum` drops its applicable values (no stale value lists).
      record.enum_values = null;
    }
  } else if (patch.enum_values !== undefined && record.data_type === 'enum') {
    if (patch.enum_values.length < 2) {
      throw httpErrors.validation([
        {
          field: 'enum_values',
          code: 'INVALID_ENUM_VALUES',
          message: 'enum_values needs at least 2 entries when data_type=enum.',
        },
      ]);
    }
    record.enum_values = patch.enum_values;
  }

  try {
    await record.save();
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw httpErrors.stateConflict(
        `Attribute key '${record.key}' already exists in this category.`,
      );
    }
    throw error;
  }

  await recordAudit({
    actorUserId,
    action: 'attribute.updated',
    targetType: 'attribute_definition',
    targetId: record._id,
    requestId: ctx.requestId,
    payload: { fields: Object.keys(patch) },
  });
  return toAttributeView(record);
}
