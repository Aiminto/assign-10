import { randomBytes, randomUUID } from 'node:crypto';

/** Opaque resource identifier (UUID v4). */
export const newId = (): string => randomUUID();

/** High-entropy opaque token for sessions and CSRF (base64url, 256-bit). */
export const newToken = (): string => randomBytes(32).toString('base64url');
