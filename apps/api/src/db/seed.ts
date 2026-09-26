import { getEnv } from '../config/env';
import { ejecutarCli } from './cli';
import { db } from './client';
import { esHostLocal } from './hosts';
import { asegurarAdmin, sembrarBase, sembrarDemo } from './seeds';

async function sembrar(): Promise<void> {
  const { NODE_ENV, DATABASE_URL, SEED_ADMIN_EMAIL, SEED_ADMIN_PASSWORD } = getEnv();

  await db.transaction(async (tx) => {
    await sembrarBase(tx);
    const creado = await asegurarAdmin(tx, { email: SEED_ADMIN_EMAIL, password: SEED_ADMIN_PASSWORD });
    console.log(`Seed base al día. Administrador: ${creado ? 'creado' : 'ya existía'}.`);
  });

  // Los datos demo solo van a una base de desarrollo local: nunca a producción ni a Supabase por un .env equivocado.
  if (NODE_ENV !== 'development') return;
  if (!esHostLocal(DATABASE_URL)) {
    console.log('Datos demo omitidos: la base no es local.');
    return;
  }
  const cargados = await db.transaction((tx) => sembrarDemo(tx, SEED_ADMIN_PASSWORD ?? ''));
  console.log(cargados ? 'Datos demo cargados.' : 'Datos demo ya cargados.');
}

await ejecutarCli(sembrar);
