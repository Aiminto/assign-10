import { describe, expect, it } from 'vitest';

import { verifyCsrf } from '../../src/http/csrf';
import { isAppError } from '../../src/shared/errors';
import { normalizeEmail } from '../../src/modules/auth/auth.service';
import {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  pageMeta,
  parsePagination,
} from '../../src/shared/pagination';

describe('CSRF double-submit check (NFR-SEC-02)', () => {
  const token = 'abc123token';

  it('accepts matching cookie and header', () => {
    expect(verifyCsrf(token, token)).toBe(true);
  });

  it('rejects a missing cookie, missing header, or mismatch', () => {
    expect(verifyCsrf(undefined, token)).toBe(false);
    expect(verifyCsrf(token, undefined)).toBe(false);
    expect(verifyCsrf(token, `${token}x`)).toBe(false);
    expect(verifyCsrf(token, token.slice(0, -1))).toBe(false);
  });

  it('rejects duplicate headers (fail closed)', () => {
    expect(verifyCsrf(token, [token, 'other'])).toBe(false);
  });
});

describe('pagination (docs/api.md §1.2)', () => {
  it('applies defaults', () => {
    expect(parsePagination({})).toEqual({ limit: DEFAULT_LIMIT, offset: 0 });
  });

  it('rejects a limit above the maximum', () => {
    try {
      parsePagination({ limit: String(MAX_LIMIT + 1) });
      throw new Error('expected a validation error');
    } catch (error) {
      expect(isAppError(error)).toBe(true);
      if (isAppError(error)) {
        expect(error.status).toBe(422);
        expect(error.code).toBe('VALIDATION_FAILED');
      }
    }
  });

  it('rejects non-integer and negative values', () => {
    expect(() => parsePagination({ limit: 'abc' })).toThrow();
    expect(() => parsePagination({ offset: '-1' })).toThrow();
  });

  it('computes has_more', () => {
    expect(pageMeta(20, 0, 45)).toEqual({
      limit: 20,
      offset: 0,
      total: 45,
      has_more: true,
    });
    expect(pageMeta(20, 40, 45)).toEqual({
      limit: 20,
      offset: 40,
      total: 45,
      has_more: false,
    });
  });
});

describe('identity normalization (FR-AUTH-01)', () => {
  it('lowercases and trims email', () => {
    expect(normalizeEmail('  Buyer@Example.COM ')).toBe('buyer@example.com');
  });
});
