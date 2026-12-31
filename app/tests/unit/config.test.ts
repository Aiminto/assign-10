import { describe, expect, it } from 'vitest';

import { ConfigError, loadConfig } from '../../src/shared/config';

const baseEnv = {
  NODE_ENV: 'test',
  SESSION_SECRET: 'test-session-secret-0123456789',
  COOKIE_SECURE: 'false',
} as NodeJS.ProcessEnv;

describe('WEB_ORIGINS (ADR-014 §4, separate storefront deployment)', () => {
  it('defaults to the local storefront ports outside production', () => {
    expect(loadConfig(baseEnv).webOrigins).toEqual([
      'http://localhost:3000',
      'http://localhost:3001',
    ]);
  });

  it('parses an explicit comma-separated allow-list', () => {
    const config = loadConfig({
      ...baseEnv,
      WEB_ORIGINS: 'https://app.example.com, http://localhost:3001',
    });
    expect(config.webOrigins).toEqual([
      'https://app.example.com',
      'http://localhost:3001',
    ]);
  });

  it('normalizes entries to the bare origin browsers actually send', () => {
    const config = loadConfig({ ...baseEnv, WEB_ORIGINS: 'https://app.example.com/' });
    expect(config.webOrigins).toEqual(['https://app.example.com']);
  });

  it('rejects entries that are not bare http(s) origins', () => {
    expect(() => loadConfig({ ...baseEnv, WEB_ORIGINS: 'not-a-url' })).toThrow(
      ConfigError,
    );
    expect(() =>
      loadConfig({ ...baseEnv, WEB_ORIGINS: 'ftp://files.example.com' }),
    ).toThrow(ConfigError);
    expect(() =>
      loadConfig({ ...baseEnv, WEB_ORIGINS: 'https://app.example.com/shop' }),
    ).toThrow(ConfigError);
  });

  it('requires an explicit allow-list in production', () => {
    const production = {
      NODE_ENV: 'production',
      SESSION_SECRET: 'prod-secret-0123456789abcdef',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/marketplace',
      COOKIE_SECURE: 'true',
    } as NodeJS.ProcessEnv;

    expect(() => loadConfig(production)).toThrow(/WEB_ORIGINS/);
    expect(() => loadConfig({ ...production, WEB_ORIGINS: ' , ' })).toThrow(
      /WEB_ORIGINS/,
    );
    expect(
      loadConfig({ ...production, WEB_ORIGINS: 'https://app.example.com' }).webOrigins,
    ).toEqual(['https://app.example.com']);
  });

  it('requires Secure cookies in production (api.md §1.1)', () => {
    const production = {
      NODE_ENV: 'production',
      SESSION_SECRET: 'prod-secret-0123456789abcdef',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/marketplace',
      WEB_ORIGINS: 'https://app.example.com',
      COOKIE_SECURE: 'false',
    } as NodeJS.ProcessEnv;

    expect(() => loadConfig(production)).toThrow(/COOKIE_SECURE/);
    expect(() => loadConfig({ ...production, COOKIE_SECURE: 'true' })).not.toThrow();
  });
});
