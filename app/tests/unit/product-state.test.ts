import { describe, expect, it } from 'vitest';

import {
  PRODUCT_TRANSITIONS,
  isLegalTransition,
  type ProductStatus,
} from '../../src/modules/catalog/product.model';

/**
 * FR-PROD-01..06 state machine (docs/domain.md §4.1, OQ-30 resolved
 * 2026-12-27): the five documented transitions plus `archived → inactive`
 * (admin restore) and `inactive → draft` (the diagram's "edit" arrow).
 * Every other pair must be rejected by the service as
 * `422 ILLEGAL_STATE_TRANSITION`.
 */
describe('product state machine (FR-PROD-01, OQ-30)', () => {
  const allStatuses: ProductStatus[] = [
    'draft',
    'pending_review',
    'active',
    'inactive',
    'archived',
  ];

  const legalPairs: Array<[ProductStatus, ProductStatus]> = [
    ['draft', 'pending_review'],
    ['pending_review', 'active'],
    ['pending_review', 'draft'],
    ['active', 'inactive'],
    ['inactive', 'archived'],
    ['inactive', 'draft'],
    ['archived', 'inactive'],
  ];

  it('exposes exactly the documented legal transitions', () => {
    for (const from of allStatuses) {
      for (const to of allStatuses) {
        const expected = legalPairs.some(
          ([pairFrom, pairTo]) => pairFrom === from && pairTo === to,
        );
        expect(
          isLegalTransition(from, to),
          `${from} → ${to} should be ${expected ? 'legal' : 'illegal'}`,
        ).toBe(expected);
      }
    }
  });

  it('never allows a self-transition', () => {
    for (const status of allStatuses) {
      expect(isLegalTransition(status, status)).toBe(false);
    }
  });

  it('rejects shortcuts through the pipeline', () => {
    expect(isLegalTransition('draft', 'active')).toBe(false);
    expect(isLegalTransition('draft', 'archived')).toBe(false);
    expect(isLegalTransition('active', 'archived')).toBe(false);
    expect(isLegalTransition('active', 'draft')).toBe(false);
    expect(isLegalTransition('archived', 'draft')).toBe(false);
    expect(isLegalTransition('archived', 'active')).toBe(false);
  });

  it('keeps the table total: every status has at least one exit', () => {
    for (const status of allStatuses) {
      expect(PRODUCT_TRANSITIONS[status].length).toBeGreaterThan(0);
    }
  });
});
