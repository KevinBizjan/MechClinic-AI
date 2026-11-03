import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { config } from 'dotenv';
// Con extensión: Vite carga la config sin resolver imports sueltos y avisa si faltan.
import { HOSTS_LOCALES } from '../src/db/hosts.ts';

const BASE_DE_TESTS = 'taller_test';

function variablesDelArchivo(): Record<string, string | undefined> {
  const delArchivo: Record<string, string | undefined> = {};
  config({
    path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '../../.env')],
    processEnv: delArchivo,
    quiet: true,
  });
  return delArchivo;
}

/**
 * URL de `taller_test` en el mismo servidor que DATABASE_URL (el entorno o el .env). Siempre esa base y
 * solo en un host local: los tests truncan tablas y no pueden tocar `taller` ni un servidor remoto.
 */
export function urlBaseDeTests(): string {
  const delArchivo = variablesDelArchivo();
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

// RustFS del docker compose (ADR-021): los mismos valores que el `.env.example`. Los tests de integración usan un
// almacenamiento en memoria; sólo `test/storage/` habla con el bucket real.
const S3_POR_DEFECTO = {
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_BUCKET: 'adjuntos',
  S3_ACCESS_KEY: 'rustfsadmin',
  S3_SECRET_KEY: 'rustfsadmin',
} as const;

function s3DeTests(): Record<string, string> {
  const delArchivo = variablesDelArchivo();
  return Object.fromEntries(
    Object.entries(S3_POR_DEFECTO).map(([clave, porDefecto]) => [
      clave,
      process.env[clave] || delArchivo[clave] || porDefecto,
    ]),
  );
}

/** Variables mínimas para que `getEnv()` valide dentro de los workers; el secreto es aleatorio por corrida. */
export function envDeTests(): Record<string, string> {
  return {
    ...s3DeTests(),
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
