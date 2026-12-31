import { validation } from './errors';

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export interface Page {
  limit: number;
  offset: number;
}

export interface PageMeta {
  limit: number;
  offset: number;
  total: number;
  has_more: boolean;
}

/** `limit` (default 20, max 100) and `offset` — docs/api.md §1.2. */
export function parsePagination(query: { limit?: unknown; offset?: unknown }): {
  limit: number;
  offset: number;
} {
  const parse = (raw: unknown, fallback: number, field: string): number => {
    if (raw === undefined || raw === '') return fallback;
    const value = typeof raw === 'string' ? Number(raw) : NaN;
    if (!Number.isInteger(value) || value < 0) {
      throw validation([
        {
          field,
          code: 'INVALID_PAGINATION',
          message: `${field} must be a non-negative integer.`,
        },
      ]);
    }
    return value;
  };
  const limit = parse(query.limit, DEFAULT_LIMIT, 'limit');
  const offset = parse(query.offset, 0, 'offset');
  if (limit > MAX_LIMIT) {
    throw validation([
      {
        field: 'limit',
        code: 'INVALID_PAGINATION',
        message: `limit must be at most ${MAX_LIMIT}.`,
      },
    ]);
  }
  return { limit, offset };
}

export function pageMeta(limit: number, offset: number, total: number): PageMeta {
  return { limit, offset, total, has_more: offset + limit < total };
}
