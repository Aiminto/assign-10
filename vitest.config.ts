import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['app/tests/**/*.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 20_000,
    // Each test file builds its own in-memory database; forks keep them isolated.
    pool: 'forks',
    // Pin the mongod build so a fresh machine downloads exactly one binary
    // instead of resolving "latest" mid-suite (a ~640MB surprise).
    env: { MONGOMS_VERSION: '8.2.6' },
  },
});
