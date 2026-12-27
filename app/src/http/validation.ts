import type { Request } from 'express';
import type { z } from 'zod';

import { httpErrors, validation, type FieldError } from '../shared/errors';

/**
 * Boundary validation: every request body/query is parsed by a schema before
 * it reaches a module (NFR-SEC-04). Failures become 422 with field details.
 */
export function parseWith<T>(
  schema: z.ZodType<T>,
  value: unknown,
  source: 'body' | 'query' = 'body',
): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    const errors: FieldError[] = result.error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join('.') : source,
      code: issue.code.toUpperCase(),
      message: issue.message,
    }));
    throw validation(errors);
  }
  return result.data;
}

/**
 * Reads a single-segment route param. Express 5 types params as
 * `string | string[]` (repeated params collapse to arrays); ids and slugs are
 * always single segments, so anything else cannot name a resource (404).
 */
export function pathParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string' || value.length === 0) {
    throw httpErrors.notFound('Resource');
  }
  return value;
}
