import { timingSafeEqual } from 'node:crypto';

export const CSRF_COOKIE = 'csrf';
export const CSRF_HEADER = 'x-csrf-token';
export const SESSION_COOKIE = 'sid';

/**
 * Double-submit CSRF check (NFR-SEC-02): the token must be present in both a
 * readable cookie and the `X-CSRF-Token` header of every state-changing
 * request. Comparison is constant-time.
 */
export function verifyCsrf(
  cookieValue: string | undefined,
  headerValue: string | string[] | undefined,
): boolean {
  // Duplicate headers are rejected outright (fail closed) rather than picked apart.
  if (Array.isArray(headerValue)) return false;
  if (!cookieValue || !headerValue) return false;
  const left = Buffer.from(cookieValue);
  const right = Buffer.from(headerValue);
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export const isMutatingMethod = (method: string): boolean =>
  method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';
