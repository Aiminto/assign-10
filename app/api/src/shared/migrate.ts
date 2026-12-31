import { ensureIndexes } from './db';

/**
 * Schema bootstrap (ADR-013): mongoose models declare indexes; this runs
 * them idempotently at boot, in tests, and via `npm run migrate`.
 * Seeding (categories/attributes) lives with its owning module and is called
 * by the composition root after this step.
 */
export async function runMigrations(): Promise<string[]> {
  return ensureIndexes();
}
