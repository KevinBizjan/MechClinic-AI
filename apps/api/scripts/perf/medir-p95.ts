import { type ChildProcess, spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { FixturePerf } from '../../src/db/seeds/volumen';
import { iniciarSesiones, medirRuta, type ResultadoRuta } from './cliente-http';
import { ENV_PERF, URL_SALUD } from './env';
import { RUTAS } from './rutas';

// M9-P2 (docs/plan/notas/rendimiento.md): orquesta la medición de p95 contra la API real, levantada como
// proceso hijo con el entorno de `taller_perf`. No va a CI (es un ticket de verificación manual, 🧭).

const TIMEOUT_ARRANQUE_MS = 60_000;

const RUTA_FIXTURE = resolve(process.cwd(), 'scripts/perf/fixture.json');

async function leerFixture(): Promise<FixturePerf> {
  try {
    return JSON.parse(await readFile(RUTA_FIXTURE, 'utf-8')) as FixturePerf;
  } catch {
    throw new Error(
      `No se encontró ${RUTA_FIXTURE}. Corré antes: pnpm --filter api db:reset && pnpm --filter api db:seed && pnpm --filter api db:seed:volumen (contra taller_perf).`,
    );
  }
}

function levantarApi(): ChildProcess {
  // `shell: true`: en Windows `pnpm` es un shim .cmd que `spawn` no resuelve solo por PATH.
  return spawn('pnpm', ['exec', 'tsx', 'src/main.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, ...ENV_PERF },
    stdio: 'inherit',
    shell: true,
  });
}

async function esperarSalud(limiteMs: number): Promise<void> {
  const limite = Date.now() + limiteMs;
  while (Date.now() < limite) {
    try {
      const respuesta = await fetch(URL_SALUD);
      if (respuesta.ok) return;
    } catch {
      // La API todavía no levantó: se reintenta.
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`La API no respondió en ${URL_SALUD} dentro de ${limiteMs}ms.`);
}

function imprimirTabla(resultados: ResultadoRuta[]): void {
  console.log('\n| Ruta | Rol | p50 (ms) | p95 (ms) | ¿> 2000ms? |');
  console.log('|---|---|---|---|---|');
  for (const r of resultados) {
    const marca = r.p95 > 2000 ? '**SÍ**' : 'no';
    console.log(`| ${r.nombre} | ${r.rol} | ${r.p50.toFixed(0)} | ${r.p95.toFixed(0)} | ${marca} |`);
  }
  const peores = resultados.filter((r) => r.p95 > 2000);
  console.log(
    peores.length === 0
      ? '\n✔ p95 < 2000ms en las 15 rutas.'
      : `\n✘ ${peores.length} ruta(s) superan 2000ms de p95: ${peores.map((r) => r.nombre).join(', ')}`,
  );
}

async function medir(): Promise<void> {
  const fixture = await leerFixture();
  const api = levantarApi();
  const cerrarApi = () => api.kill('SIGTERM');
  process.once('exit', cerrarApi);

  try {
    await esperarSalud(TIMEOUT_ARRANQUE_MS);
    const sesiones = await iniciarSesiones(fixture);

    const resultados: ResultadoRuta[] = [];
    for (const ruta of RUTAS) {
      const resultado = await medirRuta(ruta, sesiones[ruta.rol], fixture);
      console.log(`${resultado.nombre}: p50=${resultado.p50.toFixed(0)}ms p95=${resultado.p95.toFixed(0)}ms`);
      resultados.push(resultado);
    }

    imprimirTabla(resultados);
  } finally {
    cerrarApi();
  }
}

await medir();
