import { describe, expect, it } from 'vitest';

import {
  checkPasswordPolicy,
  hashPassword,
  verifyPassword,
} from '../../src/shared/password';

describe('password policy (FR-AUTH-01)', () => {
  it('rejects passwords shorter than 12 characters', () => {
    const result = checkPasswordPolicy('Ab3!x');
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('PASSWORD_TOO_SHORT');
  });

  it('rejects long passwords with fewer than three character classes', () => {
    const result = checkPasswordPolicy('abcdefghijkl');
    expect(result.ok).toBe(false);
    expect(result.violations.map((v) => v.code)).toContain('PASSWORD_TOO_WEAK');
  });

  it('accepts 12+ characters spanning at least three classes', () => {
    expect(checkPasswordPolicy('Abc123456789').ok).toBe(true);
    expect(checkPasswordPolicy('Passw0rd!xyz').ok).toBe(true);
    expect(checkPasswordPolicy('Aa1Aa1Aa1Aa1').ok).toBe(true);
  });

  it('reports violations against the password field', () => {
    const result = checkPasswordPolicy('short');
    expect(result.violations.every((v) => v.field === 'password')).toBe(true);
  });
});

describe('password hashing (FR-AUTH-06)', () => {
  it('never stores plaintext and verifies the right password', async () => {
    const stored = await hashPassword('Passw0rd!xyz');
    expect(stored).not.toContain('Passw0rd!xyz');
    expect(stored.startsWith('scrypt$')).toBe(true);
    await expect(verifyPassword('Passw0rd!xyz', stored)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const stored = await hashPassword('Passw0rd!xyz');
    await expect(verifyPassword('Passw0rd!abc', stored)).resolves.toBe(false);
  });

  it('salts: identical passwords hash differently', async () => {
    const [a, b] = await Promise.all([
      hashPassword('Passw0rd!xyz'),
      hashPassword('Passw0rd!xyz'),
    ]);
    expect(a).not.toBe(b);
  });

  it('fails closed on malformed stored values', async () => {
    await expect(verifyPassword('anything', 'not-a-hash')).resolves.toBe(false);
    await expect(verifyPassword('anything', 'scrypt$1$1$1$$')).resolves.toBe(false);
  });
});
