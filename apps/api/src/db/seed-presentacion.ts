import { ejecutarCli } from './cli';
import { db } from './client';
import { sembrarPresentacion } from './seeds/presentacion';

// M9-P5 (docs/plan/trazabilidad-tfi.md §3): datos realistas para el guion de demostración, sobre el seed base
// + demo ya cargados (`pnpm --filter api db:seed`, que en NODE_ENV=development también corre `sembrarDemo`).
// A diferencia del seed de volumen de M9-P2, éste SÍ puede correr contra un ambiente real para la defensa
// (M9-P6): no tiene guardia de "sólo local", sólo es idempotente.
async function sembrar(): Promise<void> {
  const cargado = await db.transaction((tx) => sembrarPresentacion(tx));
  console.log(cargado ? 'Datos de presentación cargados.' : 'Datos de presentación ya estaban cargados.');
}

await ejecutarCli(sembrar);
