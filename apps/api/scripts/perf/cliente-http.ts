import type { FixturePerf } from '../../src/db/seeds/volumen';
import { URL_API } from './env';
import type { Rol, RutaPerf } from './rutas';

// Pacing bajo el rate limit general (300 req/min/IP, apps/api/src/shared/http/rate-limit.ts): un 429 acá es un
// bug del script, no un resultado válido — nunca se reintenta en silencio.
const ESPERA_ENTRE_REQUESTS_MS = 250; // ~4 req/seg
const MUESTRAS_DESCARTADAS = 5;
const MUESTRAS_MEDIDAS = 40;

const dormir = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

async function login(email: string, password: string): Promise<string> {
  const respuesta = await fetch(`${URL_API}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!respuesta.ok) throw new Error(`Login falló para ${email}: HTTP ${respuesta.status}`);
  const { accessToken } = (await respuesta.json()) as { accessToken: string };
  return accessToken;
}

/** Un login por rol (ADMIN con las credenciales del seed base, MECANICO y CLIENTE con las del seed de volumen). */
export async function iniciarSesiones(fixture: FixturePerf): Promise<Record<Rol, string>> {
  return {
    admin: await login('admin@taller.local', 'admin-desarrollo-123'),
    mecanico: await login(fixture.mecanico.email, fixture.mecanico.clave),
    cliente: await login(fixture.clienteAncla.email, fixture.clienteAncla.clave),
  };
}

function percentil(tiemposOrdenados: number[], p: number): number {
  const indice = Math.min(tiemposOrdenados.length - 1, Math.ceil((p / 100) * tiemposOrdenados.length) - 1);
  return tiemposOrdenados[indice] ?? 0;
}

export interface ResultadoRuta {
  nombre: string;
  rol: Rol;
  p50: number;
  p95: number;
}

async function medirUnaVez(path: string, token: string): Promise<{ tiempoMs: number; status: number }> {
  const inicio = performance.now();
  const respuesta = await fetch(`${URL_API}${path}`, { headers: { authorization: `Bearer ${token}` } });
  // Consume el body entero: el tiempo tiene que incluir la transferencia, no sólo la llegada de los headers.
  await respuesta.arrayBuffer();
  return { tiempoMs: performance.now() - inicio, status: respuesta.status };
}

/** 5 muestras de warm-up descartadas + 40 medidas, secuenciales (no concurrentes: así se mide la ruta, no la
 * contención del pool entre rutas), con pacing fijo entre cada request. */
export async function medirRuta(ruta: RutaPerf, token: string, fixture: FixturePerf): Promise<ResultadoRuta> {
  const path = ruta.ruta(fixture);

  for (let i = 0; i < MUESTRAS_DESCARTADAS; i++) {
    await medirUnaVez(path, token);
    await dormir(ESPERA_ENTRE_REQUESTS_MS);
  }

  const tiempos: number[] = [];
  for (let i = 0; i < MUESTRAS_MEDIDAS; i++) {
    const { tiempoMs, status } = await medirUnaVez(path, token);
    if (status === 429) {
      throw new Error(
        `Rate limit alcanzado midiendo "${ruta.nombre}" (${path}): hay que bajar el pacing del script, no es un resultado válido.`,
      );
    }
    if (status >= 400) throw new Error(`"${ruta.nombre}" devolvió HTTP ${status} (${path}).`);
    tiempos.push(tiempoMs);
    await dormir(ESPERA_ENTRE_REQUESTS_MS);
  }

  tiempos.sort((a, b) => a - b);
  return { nombre: ruta.nombre, rol: ruta.rol, p50: percentil(tiempos, 50), p95: percentil(tiempos, 95) };
}
