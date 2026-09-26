import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env';

export const pool = new Pool({ connectionString: getEnv().DATABASE_URL });

// Sin un listener, el error de un cliente inactivo del pool (p. ej. Postgres se reinicia) tumba el proceso.
// Se reemplaza por pino cuando exista el logger (M2-P1).
pool.on('error', (error) => {
  console.error(`[db] error en un cliente inactivo del pool: ${error.message}`);
});

// `casing` traduce los nombres camelCase del schema TS a snake_case en SQL (docs/03 §1).
export const db = drizzle({ client: pool, casing: 'snake_case' });

export const closeDb = (): Promise<void> => pool.end();
