import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const dataDir = path.join(rootDir, '.pgdata');
const port = Number(process.env.EMBEDDED_PG_PORT || 5433);

async function main() {
  fs.mkdirSync(dataDir, { recursive: true });
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
    onLog: (msg) => {
      if (process.env.DEBUG_PG) console.log(msg);
    },
    onError: (err) => console.error('[embedded-postgres]', err),
  });

  const pgVersionFile = path.join(dataDir, 'PG_VERSION');
  if (!fs.existsSync(pgVersionFile)) {
    console.log(`[db] Initializing embedded PostgreSQL cluster in ${dataDir}...`);
    await pg.initialise();
  }

  console.log(`[db] Starting embedded PostgreSQL on port ${port}...`);
  await pg.start();

  try {
    await pg.createDatabase('twiggy_genie');
    console.log('[db] Created database "twiggy_genie".');
  } catch (err) {
    const message = String(err?.message || err);
    if (!message.includes('already exists')) {
      console.log('[db] Database ready:', message);
    }
  }

  console.log(`[db] PostgreSQL ready at postgresql://postgres:postgres@127.0.0.1:${port}/twiggy_genie?schema=public`);

  const shutdown = async () => {
    console.log('\n[db] Stopping embedded PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[db] Failed to start embedded PostgreSQL:', err);
  process.exit(1);
});
