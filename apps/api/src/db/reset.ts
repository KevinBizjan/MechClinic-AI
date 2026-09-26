import { sql } from 'drizzle-orm';
import { ejecutarCli } from './cli';
import { db } from './client';
import { exigirBaseLocal } from './guardias';
import { aplicarMigraciones } from './migrator';

async function resetearBase(): Promise<void> {
  exigirBaseLocal('db:reset');

  // El schema `drizzle` guarda el registro de migraciones: si sobrevive, se darían por aplicadas migraciones inexistentes.
  // En una transacción: o se resetea completo o no se toca nada.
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
