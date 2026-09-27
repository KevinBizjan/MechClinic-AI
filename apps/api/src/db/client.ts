import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env';
import * as schema from './schema';

export const pool = new Pool({ connectionString: getEnv().DATABASE_URL });

// Sin listener, el error de un cliente inactivo (p. ej. Postgres se reinicia) tumba el proceso.
pool.on('error', (error) => {
  console.error(`[db] error en un cliente inactivo del pool: ${error.message}`);
});

// camelCase en TS, snake_case en SQL (docs/03 §1).
export const db = drizzle({ client: pool, casing: 'snake_case', schema });

export const closeDb = (): Promise<void> => pool.end();

/** `SELECT 1` del readiness check (GET /api/ready). */
export async function verificarBase(): Promise<void> {
  await pool.query('select 1');
}
