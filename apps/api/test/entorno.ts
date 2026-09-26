import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { config } from 'dotenv';
// Con extensión: Vite carga la config sin resolver imports sueltos y avisa si faltan.
import { HOSTS_LOCALES } from '../src/db/hosts.ts';

const BASE_DE_TESTS = 'taller_test';

/**
 * URL de `taller_test` en el mismo servidor que DATABASE_URL (el entorno o el .env). Siempre esa base y
 * solo en un host local: los tests truncan tablas y no pueden tocar `taller` ni un servidor remoto.
 */
export function urlBaseDeTests(): string {
  const delArchivo: Record<string, string | undefined> = {};
  config({
    path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')],
    processEnv: delArchivo,
    quiet: true,
  });
  const origen = process.env.DATABASE_URL || delArchivo.DATABASE_URL;
  if (!origen) throw new Error('Los tests de integración necesitan DATABASE_URL (ver .env.example).');

  const url = new URL(origen);
  if (!HOSTS_LOCALES.has(url.hostname)) {
    throw new Error(
      `Los tests de integración solo corren contra una base local, no contra "${url.hostname}".`,
    );
  }
  url.pathname = `/${BASE_DE_TESTS}`;
  return url.toString();
}

/** Variables mínimas para que `getEnv()` valide dentro de los workers; el secreto es aleatorio por corrida. */
export function envDeTests(): Record<string, string> {
  return {
    NODE_ENV: 'test',
    PORT: '3000',
    APP_URL: 'http://localhost:5173',
    DATABASE_URL: urlBaseDeTests(),
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_ACCESS_TTL: '15m',
    REFRESH_TTL_DAYS: '7',
    LOG_LEVEL: 'silent',
    LLM_PROVIDER: 'fake',
    SMTP_URL: 'smtp://localhost:1025',
  };
}
