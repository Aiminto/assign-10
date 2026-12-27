import {
  createHmac,
  randomBytes,
  scrypt,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';

import { validation, type FieldError } from './errors';

/**
 * Password hashing (FR-AUTH-06): scrypt from Node's standard library —
 * no third-party crypto dependency, memory-hard parameters.
 */
const PARAMS = { N: 16384, r: 8, p: 1, keylen: 64, maxmem: 64 * 1024 * 1024 };

/** Promise wrapper around callback-style `crypto.scrypt`. */
function deriveKey(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, derived) =>
      error ? reject(error) : resolve(derived),
    );
  });
}

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MIN_CLASSES = 3;

export interface PolicyResult {
  ok: boolean;
  violations: FieldError[];
}

/**
 * Password policy (FR-AUTH-01): at least 12 characters and at least three of
 * {lowercase, uppercase, digit, symbol}.
 */
export function checkPasswordPolicy(password: string): PolicyResult {
  const violations: FieldError[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) {
    violations.push({
      field: 'password',
      code: 'PASSWORD_TOO_SHORT',
      message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
    });
  }
  const classes = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^a-zA-Z0-9]/].filter((re) =>
    re.test(password),
  ).length;
  if (classes < PASSWORD_MIN_CLASSES) {
    violations.push({
      field: 'password',
      code: 'PASSWORD_TOO_WEAK',
      message: `Password must combine at least ${PASSWORD_MIN_CLASSES} of: lowercase, uppercase, digit, symbol.`,
    });
  }
  return { ok: violations.length === 0, violations };
}

/** Throws a 422 with per-field details when the policy is not met. */
export function assertPasswordPolicy(password: string, field = 'password'): void {
  const result = checkPasswordPolicy(password);
  if (!result.ok) {
    throw validation(
      result.violations.map((violation) => ({ ...violation, field })),
      'Password does not meet the policy.',
    );
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await deriveKey(password, salt, PARAMS.keylen, {
    N: PARAMS.N,
    r: PARAMS.r,
    p: PARAMS.p,
    maxmem: PARAMS.maxmem,
  });
  const { N, r, p } = PARAMS;
  return [
    'scrypt',
    N,
    r,
    p,
    salt.toString('base64url'),
    derived.toString('base64url'),
  ].join('$');
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64 ?? '', 'base64url');
  const expected = Buffer.from(hashB64 ?? '', 'base64url');
  if (salt.length === 0 || expected.length === 0) return false;
  try {
    const derived = await deriveKey(password, salt, expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
      maxmem: PARAMS.maxmem,
    });
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

/**
 * Constant-work comparison for unknown accounts (FR-AUTH-02): the login path
 * verifies against a real hash so unknown-email and wrong-password responses
 * take the same time.
 */
let dummyHash: string | null = null;
export async function dummyPasswordHash(): Promise<string> {
  if (!dummyHash) dummyHash = await hashPassword(randomBytes(24).toString('hex'));
  return dummyHash;
}

/** Session token → stored digest (ADR-005): HMAC-SHA256 keyed by SESSION_SECRET. */
export function digestToken(token: string, secret: string): string {
  return createHmac('sha256', secret).update(token).digest('hex');
}
