import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { MIGRATIONS_FOLDER } from '../src/db/rutas';
import { recrearSchemas } from '../src/db/schemas';
import { urlBaseDeTests } from './entorno';

// Corre una vez, en el proceso principal (no en los workers): deja `taller_test` recién migrada, así una
// migración regenerada nunca convive con un schema viejo.
export default async function setup(): Promise<void> {
  const pool = new Pool({ connectionString: urlBaseDeTests() });
  try {
    await recrearSchemas(pool);
    await migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS_FOLDER });
  } finally {
    await pool.end();
  }
}
