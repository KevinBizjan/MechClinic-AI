import { getEnv } from '../config/env';
import { ejecutarCli } from './cli';
import { db } from './client';
import { exigirBaseLocal } from './guardias';
import { sembrarVolumen } from './seeds/volumen';

// M9-P2 (docs/plan/notas/rendimiento.md): seed de volumen para medir p95. Nunca contra producción ni un host
// remoto: son 35.000+ filas de prueba, pensadas para una base dedicada (`taller_perf`), no para `taller`.
async function sembrar(): Promise<void> {
  exigirBaseLocal('db:seed:volumen');
  const { SEED_ADMIN_PASSWORD } = getEnv();
  const cargado = await sembrarVolumen(db, SEED_ADMIN_PASSWORD ?? 'admin-desarrollo-123');
  console.log(cargado ? 'Datos de volumen cargados.' : 'Datos de volumen ya estaban cargados.');
}

await ejecutarCli(sembrar);
