import { randomBytes } from 'node:crypto';

// M9-P2 (docs/plan/notas/rendimiento.md): mismo patrón que ENV_API de playwright.config.ts (M9-P1) — fija
// el entorno del proceso hijo de la API sin tocar código ni .env. `loadEnv()` nunca pisa una variable ya
// presente en `process.env` (apps/api/src/config/env.ts).

export const PUERTO_API = 3000;
export const URL_API = `http://localhost:${PUERTO_API}/api/v1`;
export const URL_SALUD = `http://localhost:${PUERTO_API}/api/health`;

export const ENV_PERF: Record<string, string> = {
  NODE_ENV: 'development',
  PORT: String(PUERTO_API),
  APP_URL: 'http://localhost:5173',
  // Puerto 5433: igual que playwright.config.ts (M9-P1), por el Postgres nativo de Windows en el 5432 por defecto.
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5433/taller_perf',
  // Al azar por corrida: no hay razón para que sea un valor fijo en el repo (mismo criterio que playwright.config.ts).
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_ACCESS_TTL: '15m',
  REFRESH_TTL_DAYS: '7',
  LOG_LEVEL: 'warn',
  LLM_PROVIDER: 'fake',
  SMTP_URL: 'smtp://localhost:1025',
  SEED_ADMIN_EMAIL: 'admin@taller.local',
  SEED_ADMIN_PASSWORD: 'admin-desarrollo-123',
};
