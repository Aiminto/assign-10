import { buildApp } from './app';
import { ConfigError, loadConfig } from '../shared/config';
import { connectDb, disconnectDb } from '../shared/db';
import { runMigrations } from '../shared/migrate';
import { createLogger } from '../shared/logger';
import { seedCatalog } from '../modules/catalog';

async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.mongodbUri) {
    throw new ConfigError(
      'MONGODB_URI is required to run the server. Copy .env.example to .env and set it.',
    );
  }

  await connectDb(config.mongodbUri);

  const app = buildApp({ config, logger: createLogger(config.logLevel) });

  // Schema baseline (indexes) and idempotent seed run before serving traffic
  // (ADR-013 replaces forward-only SQL migrations; NFR-DATA-04 intent).
  const applied = await runMigrations();
  if (applied.length > 0) console.log(`schema baseline: ${applied.join(', ')}`);
  await seedCatalog();

  const server = app.listen(config.port, '0.0.0.0');

  const shutdown = async (signal: string): Promise<void> => {
    console.log(`shutting down (${signal})`);
    // Stop accepting connections, drop idle keep-alives and let in-flight
    // requests finish before the DB connection goes away (NFR-OPS-04:
    // rolling deploys must not cut live traffic).
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
      server.closeIdleConnections();
    });
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
