import { execFileSync } from 'node:child_process';
import { ENV_API } from '../playwright.config';

/**
 * Deja `taller_e2e` limpia y sembrada antes de levantar el stack (docs/plan/M9-release.md M9-P1). Reusa
 * `db:reset`/`db:seed` tal cual: con `NODE_ENV=development` y la base local, `seeds/demo.ts` carga el admin,
 * los 2 mecánicos y la clienta de demo (Lucía Fernández) con sus vehículos — no se inventan fixtures nuevas.
 */
export default function globalSetup(): void {
  const env = { ...process.env, ...ENV_API };
  const correr = (script: string) =>
    execFileSync('pnpm', ['--filter', 'api', script], { stdio: 'inherit', env, shell: true });

  correr('db:reset');
  correr('db:seed');
}
