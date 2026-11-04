import { randomBytes } from 'node:crypto';
import { defineConfig, devices } from '@playwright/test';

// E2E (M9-P1, docs/plan/M9-release.md): 3 flujos críticos contra el stack local con LLM_PROVIDER=fake y una
// base sembrada (taller_e2e). Un solo motor (chromium) alcanza para el TFI; las verificaciones de 390/1280 px
// (RNF1) se resuelven adentro de cada test, usando el viewport real de cada rol (cliente=390, taller=1280),
// no duplicando el flujo entero en dos proyectos.

const URL_WEB = 'http://localhost:5173';
const URL_API_HEALTH = 'http://localhost:3000/api/health';

// `loadEnv()` (apps/api/src/config/env.ts) nunca pisa una variable ya presente en el proceso: definir esto acá
// alcanza para que `db:reset`, `db:seed` y el server real apunten a taller_e2e sin tocar código ni .env.
export const ENV_API: Record<string, string> = {
  NODE_ENV: 'development',
  PORT: '3000',
  APP_URL: URL_WEB,
  // Por defecto, puerto 5433 (no 5432): en desarrollo local este repo corre Docker Compose en 5433 porque hay
  // un Postgres nativo de Windows compitiendo en el puerto por defecto (ver POSTGRES_PORT en el .env de este
  // repo). CI pisa esto con su propio `DATABASE_URL` (services.postgres de ci.yml, puerto estándar 5432).
  DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5433/taller_e2e',
  // Aleatorio por corrida (mismo patrón que apps/api/test/entorno.ts): no hay razón para que sea un valor fijo
  // en el repo, y así un escaneo de secretos no lo marca como una credencial hardcodeada.
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_ACCESS_TTL: '15m',
  REFRESH_TTL_DAYS: '7',
  LOG_LEVEL: 'warn',
  LLM_PROVIDER: 'fake',
  SMTP_URL: 'smtp://localhost:1025',
  SEED_ADMIN_EMAIL: 'admin@taller.local',
  SEED_ADMIN_PASSWORD: 'admin-desarrollo-123',
};

export default defineConfig({
  testDir: './e2e/tests',
  fullyParallel: false, // comparten la misma base sembrada; correr en serie evita que un flujo pise a otro.
  workers: 1,
  // Flujos largos con varios roles y decenas de pasos de UI (sobre todo el 2: recepción → presupuesto de 3
  // renglones → aprobación → entrega) exceden de sobra el timeout por test de Playwright (30s) por defecto.
  timeout: 120_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : [['html', { open: 'never' }]],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: URL_WEB,
    trace: 'on-first-retry',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'e2e',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'pnpm --filter api dev',
      url: URL_API_HEALTH,
      env: ENV_API,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter web dev',
      url: URL_WEB,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
