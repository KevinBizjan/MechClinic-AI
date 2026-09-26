import { ejecutarCli } from './cli';
import { pool } from './client';
import { exigirBaseLocal } from './guardias';
import { aplicarMigraciones } from './migrator';
import { recrearSchemas } from './schemas';

async function resetearBase(): Promise<void> {
  exigirBaseLocal('db:reset');
  await recrearSchemas(pool);
  console.log('Schemas public y drizzle recreados.');
  await aplicarMigraciones();
}

await ejecutarCli(resetearBase);
