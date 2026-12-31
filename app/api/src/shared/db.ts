import mongoose from 'mongoose';

/**
 * MongoDB connection management (ADR-013). The system of record is a single
 * MongoDB database reached through mongoose; models live in each module
 * (`<feature>.model.ts`) and register themselves on import.
 *
 * Production must be a replica set: multi-document transactions (checkout)
 * are not supported on standalone deployments (ADR-013 consequence).
 */

/** SellerProfile lifecycle (docs/domain.md §4.2). */
export type SellerStatus = 'pending' | 'approved' | 'suspended';

export async function connectDb(uri: string): Promise<typeof mongoose> {
  return mongoose.connect(uri);
}

export async function disconnectDb(): Promise<void> {
  await mongoose.disconnect();
}

/** Readiness probe: 1 = connected (NFR-OPS-02). */
export function isDbReady(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Idempotent schema baseline (ADR-013): `syncIndexes()` creates the indexes
 * declared by every registered model and drops indexes no longer declared.
 * Replaces forward-only SQL migrations (NFR-DATA-04 intent preserved).
 */
export async function ensureIndexes(): Promise<string[]> {
  const names = Object.keys(mongoose.connection.models);
  for (const name of names) {
    await mongoose.connection.model(name).syncIndexes();
  }
  return names;
}

/** ISO-8601 with Z for every timestamp the API returns (NFR-DATA-02). */
export const toIso = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : new Date(value).toISOString();
