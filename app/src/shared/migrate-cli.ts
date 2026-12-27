import { ConfigError, loadConfig } from './config';
import { connectDb, disconnectDb } from './db';
import { runMigrations } from './migrate';

/** `npm run migrate` — applies the schema baseline (indexes) to MONGODB_URI. */
async function main(): Promise<void> {
  const config = loadConfig();
  if (!config.mongodbUri) {
    throw new ConfigError(
      'MONGODB_URI is required to run migrations. Copy .env.example to .env and set it.',
    );
  }
  await connectDb(config.mongodbUri);
  const applied = await runMigrations();
  console.log(`schema baseline applied for: ${applied.join(', ')}`);
  await disconnectDb();
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
