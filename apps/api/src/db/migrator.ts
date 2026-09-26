import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { getEnv } from '../config/env';
import { db, pool } from './client';

const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));
const JOURNAL = fileURLToPath(new URL('./migrations/meta/_journal.json', import.meta.url));

/** Aplica las migraciones pendientes con el migrator de Drizzle (nunca `drizzle-kit push`, docs/06 ADR-003). */
export async function aplicarMigraciones(): Promise<void> {
  // El migrator no distingue "sin conexión" de otros fallos: probar antes da un error de conexión limpio.
  await pool.query('select 1');

  // Drizzle exige el journal, que `drizzle-kit generate` crea con la primera migración. Sin él no hay nada
  // que aplicar, salvo en production: ahí una carpeta ausente es una imagen mal armada, no un repo nuevo.
  if (!existsSync(JOURNAL)) {
    if (getEnv().NODE_ENV === 'production') {
      throw new Error(`No se encontró ${JOURNAL}: la imagen no incluye las migraciones.`);
    }
    console.log('Conexión OK. Todavía no hay migraciones para aplicar (pnpm --filter api db:generate).');
    return;
  }

  await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });
  console.log('Migraciones al día.');
}
