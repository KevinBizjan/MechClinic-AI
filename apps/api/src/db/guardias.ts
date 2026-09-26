import { getEnv } from '../config/env';

// `postgres` es el servicio dentro de la red de Docker Compose.
const HOSTS_LOCALES = new Set(['localhost', '127.0.0.1', '[::1]', 'postgres']);

/** Frena los comandos destructivos: nunca con NODE_ENV=production ni contra un host que no sea local. */
export function exigirBaseLocal(comando: string): void {
  const { NODE_ENV, DATABASE_URL } = getEnv();
  if (NODE_ENV === 'production') {
    throw new Error(`${comando} está deshabilitado con NODE_ENV=production.`);
  }
  // Un .env de desarrollo apuntando por error a Supabase no debe poder vaciarlo.
  const { hostname } = new URL(DATABASE_URL);
  if (!HOSTS_LOCALES.has(hostname)) {
    throw new Error(`${comando} sólo corre contra una base local: el host "${hostname}" no está permitido.`);
  }
}
