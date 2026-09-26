import { sql } from 'drizzle-orm';
import { getEnv } from '../config/env';
import { ejecutarCli } from './cli';
import { db } from './client';
import { aplicarMigraciones } from './migrator';

// `postgres` es el nombre del servicio dentro de la red de Docker Compose.
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', 'postgres']);

async function resetearBase(): Promise<void> {
  const { NODE_ENV, DATABASE_URL } = getEnv();
  if (NODE_ENV === 'production') {
    throw new Error('db:reset está deshabilitado con NODE_ENV=production.');
  }
  // Segunda barrera: un .env de desarrollo apuntando por error a Supabase no debe poder vaciarlo.
  const { hostname } = new URL(DATABASE_URL);
  if (!HOSTS_LOCALES.has(hostname)) {
    throw new Error(`db:reset sólo corre contra una base local: el host "${hostname}" no está permitido.`);
  }

  // El migrator lleva su registro en el schema `drizzle`, aparte de `public`: si sobreviviera, Drizzle creería
  // aplicadas migraciones que ya no existen y dejaría la base vacía. Todo en una transacción (el DDL de
  // Postgres es transaccional): o se resetea completo o no se toca nada.
  await db.transaction(async (tx) => {
    await tx.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    await tx.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
    await tx.execute(sql`CREATE SCHEMA public`);
    await tx.execute(sql`GRANT ALL ON SCHEMA public TO PUBLIC`);
  });
  console.log('Schemas public y drizzle recreados.');

  await aplicarMigraciones();
}

await ejecutarCli(resetearBase);
