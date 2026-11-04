import type { Page } from '@playwright/test';
import { ENV_API } from '../playwright.config';

// Credenciales de las 3 cuentas que deja sembradas `db:seed` (apps/api/src/db/seeds/{admin,demo}.ts): el admin
// usa SEED_ADMIN_EMAIL/PASSWORD y los usuarios de demo comparten esa misma contraseña.

export const CLAVE = ENV_API.SEED_ADMIN_PASSWORD;

export const CUENTAS = {
  admin: { email: ENV_API.SEED_ADMIN_EMAIL, clave: CLAVE },
  mecanico: { email: 'mecanico1@taller.local', clave: CLAVE },
  cliente: { email: 'lucia.fernandez@example.com', clave: CLAVE },
} as const;

export type Rol = keyof typeof CUENTAS;

/** 390×844 (cliente, mobile-first) y 1280×800 (taller, desktop/tablet) — design-tokens.md §3/§8. */
export const VIEWPORT = {
  cliente: { width: 390, height: 844 },
  taller: { width: 1280, height: 800 },
} as const;

/**
 * Login real por UI para cada contexto. No usamos `storageState` reutilizable entre specs: el refresh token es
 * opaco y rota en cada uso (CLAUDE.md §6); un snapshot tomado una sola vez queda inválido apenas el primer spec
 * que lo usa dispara el refresh silencioso al cargar, así que cada browser context nuevo inicia sesión posta.
 */
export async function iniciarSesion(pagina: Page, rol: Rol): Promise<void> {
  const { email, clave } = CUENTAS[rol];
  await pagina.goto('/login');
  await pagina.getByLabel('Email').fill(email);
  await pagina.getByLabel('Contraseña', { exact: true }).fill(clave);
  await pagina.getByRole('button', { name: 'Ingresar' }).click();
  await pagina.waitForURL((url) => !url.pathname.startsWith('/login'));
}
