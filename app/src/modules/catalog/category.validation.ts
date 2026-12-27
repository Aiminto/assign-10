import { z } from 'zod';

/** Boundary schemas for categories & attribute definitions. docs/api.md §3.4. */

const slugSchema = z
  .string()
  .trim()
  // Underscores allowed: the seeded `home_appliances` slug (domain §6) must
  // pass; api.md §3.4 regex amended per OQ-33 (resolved 2026-12-27).
  .regex(/^[a-z][a-z0-9_-]{2,40}$/, 'Must match ^[a-z][a-z0-9_-]{2,40}$.');

const keySchema = z
  .string()
  .trim()
  .regex(/^[a-z][a-z0-9_]{1,40}$/, 'Must match ^[a-z][a-z0-9_]{1,40}$.');

export const createCategorySchema = z.object({
  slug: slugSchema,
  name: z.string().trim().min(1).max(100),
  sort_order: z.number().int().min(0).max(10_000),
});

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    sort_order: z.number().int().min(0).max(10_000).optional(),
    status: z.enum(['active', 'inactive']).optional(),
  })
  .refine(
    (value) =>
      value.name !== undefined ||
      value.sort_order !== undefined ||
      value.status !== undefined,
    { message: 'Provide name, sort_order or status.' },
  );

const attributeFields = {
  key: keySchema,
  label: z.string().trim().min(1).max(100),
  data_type: z.enum(['text', 'number', 'boolean', 'enum']),
  unit: z.string().trim().min(1).max(20).optional(),
  is_required: z.boolean(),
  is_filterable: z.boolean(),
  enum_values: z.array(z.string().trim().min(1).max(50)).min(1).max(100).optional(),
  sort_order: z.number().int().min(0).max(10_000).optional(),
};

export const createAttributeSchema = z
  .object(attributeFields)
  .superRefine((value, ctx) => {
    if (value.data_type === 'enum' && (value.enum_values?.length ?? 0) < 2) {
      ctx.addIssue({
        code: 'custom',
        path: ['enum_values'],
        message: 'enum_values needs at least 2 entries when data_type=enum.',
      });
    }
    if (value.data_type !== 'enum' && value.enum_values !== undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['enum_values'],
        message: 'enum_values is only valid when data_type=enum.',
      });
    }
  });

export const updateAttributeSchema = z
  .object(attributeFields)
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field.',
  })
  .superRefine((value, ctx) => {
    // data_type and enum_values must stay consistent after a partial update.
    if (value.data_type === 'enum' && value.enum_values !== undefined) {
      if (value.enum_values.length < 2) {
        ctx.addIssue({
          code: 'custom',
          path: ['enum_values'],
          message: 'enum_values needs at least 2 entries when data_type=enum.',
        });
      }
    }
    if (
      value.data_type !== undefined &&
      value.data_type !== 'enum' &&
      value.enum_values !== undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['enum_values'],
        message: 'enum_values is only valid when data_type=enum.',
      });
    }
  });

export { slugSchema, keySchema };
