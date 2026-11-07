import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearClienteConVehiculo } from '../agenda/escenario';
import { entornoDeTest } from '../app';
import { conSesion, crearCuentaEmpleado, login, tokenDe } from '../auth/cuentas';
import { crearConfiguracion } from '../factories';

// M9-P3 (docs/plan/M9-release.md, CLAUDE.md §6, docs/02 §8): rate limits, cookies, DTOs sin datos sensibles
// y que los logs no persistan el contenido de las conversaciones.

let app: Express;

beforeEach(async () => {
  ({ app } = entornoDeTest());
  await crearConfiguracion();
});

describe('rate limit de /auth/login (5 intentos/min por IP+email, docs/02 §8)', () => {
  it('al sexto intento fallido con el mismo email responde 429', async () => {
    const email = 'nadie@taller.local';
    for (let i = 0; i < 5; i++) {
      const res = await login(app, email, 'clave-incorrecta');
      expect(res.status).toBe(401);
    }
    const sexto = await login(app, email, 'clave-incorrecta');
    expect(sexto.status).toBe(429);
    expect(sexto.body.code).toBe('DEMASIADOS_INTENTOS');
  });

  it('un intento EXITOSO no consume el cupo (skipSuccessfulRequests)', async () => {
    const cuenta = await crearCuentaEmpleado('ADMIN');
    for (let i = 0; i < 5; i++) {
      const res = await login(app, cuenta.usuario.email);
      expect(res.status).toBe(200);
    }
    // Si el login exitoso consumiera cupo, este sexto ya estaría bloqueado.
    const sexto = await login(app, cuenta.usuario.email);
    expect(sexto.status).toBe(200);
  });
});

describe('rate limit del asistente (30 mensajes/hora por usuario, docs/02 §8)', () => {
  it('/asistente/consultas/:id/mensajes corta en el mensaje 31', async () => {
    // La consulta (a diferencia del triaje, que deriva a los 12 mensajes) no cierra la conversación por sí
    // sola, así que es la única de las dos rutas donde se puede llegar de verdad al límite del rate limit.
    const cuenta = await crearClienteConVehiculo();
    const sesion = conSesion(app, await tokenDe(app, cuenta.usuario.email), 'asistente/consultas');
    const { id } = (await sesion.post()).body;

    for (let i = 0; i < 30; i++) {
      const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: `pregunta ${i}` });
      expect(res.status).toBe(200);
    }
    const mensaje31 = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'pregunta 31' });
    expect(mensaje31.status).toBe(429);
    expect(mensaje31.body.code).toBe('DEMASIADOS_MENSAJES');
  }, 20_000);
});

describe('cookie de refresh (ADR-005, docs/02 §8)', () => {
  it('login pone HttpOnly, SameSite=Strict y Path=/api/v1/auth', async () => {
    const cuenta = await crearCuentaEmpleado('ADMIN');
    const res = await login(app, cuenta.usuario.email);

    const cookie = ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('refresh_token='));
    expect(cookie).toBeDefined();
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/i);
    // `Secure` sólo en production (container.ts: `segura: env.NODE_ENV === 'production'`); en test, NODE_ENV='test'.
    expect(cookie).not.toMatch(/;\s*Secure/i);
  });

  it('la respuesta del login nunca cachea (lleva el access token en el body)', async () => {
    const cuenta = await crearCuentaEmpleado('ADMIN');
    const res = await login(app, cuenta.usuario.email);
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('ningún DTO expone password_hash ni el refresh token (CLAUDE.md §6)', () => {
  const PATRONES_PROHIBIDOS = [/passwordHash/i, /password_hash/i, /refreshToken/i, /refresh_token/i];

  it('login, /auth/me y /usuarios/:id', async () => {
    const admin = await crearCuentaEmpleado('ADMIN');
    const sesionLogin = await login(app, admin.usuario.email);
    const token = sesionLogin.body.accessToken as string;
    const sesion = conSesion(app, token, 'usuarios');

    const respuestas = [
      sesionLogin,
      await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`),
      await sesion.get(`/${admin.usuario.id}`),
    ];

    for (const res of respuestas) {
      const texto = JSON.stringify(res.body);
      for (const patron of PATRONES_PROHIBIDOS) expect(texto).not.toMatch(patron);
    }
  });

  it('crear empleado y restablecer contraseña: sólo `passwordTemporal`, nunca `passwordHash`', async () => {
    const admin = await crearCuentaEmpleado('ADMIN');
    const token = await tokenDe(app, admin.usuario.email);
    const sesion = conSesion(app, token, 'usuarios');

    const creado = await sesion.post('', {
      email: `nuevo-${Date.now()}@taller.local`,
      rol: 'MECANICO',
      nombre: 'Nueva',
      apellido: 'Persona',
    });
    expect(creado.status).toBe(201);
    expect(creado.body.passwordTemporal).toBeTypeOf('string');
    expect(JSON.stringify(creado.body)).not.toMatch(/passwordHash/i);

    const restablecido = await sesion.post(`/${creado.body.empleado.id}/restablecer-password`);
    expect(restablecido.status).toBe(200);
    expect(restablecido.body.passwordTemporal).toBeTypeOf('string');
    expect(JSON.stringify(restablecido.body)).not.toMatch(/passwordHash/i);
  });
});

// --- Headers de Caddy (docs/02 §8): Caddy no corre en los tests de la API, así que se audita el archivo. ---

const AQUI = dirname(fileURLToPath(import.meta.url));
const CADDYFILE = join(AQUI, '..', '..', '..', '..', 'infra', 'Caddyfile');

describe('infra/Caddyfile declara los headers de seguridad de docs/02 §8', () => {
  const texto = readFileSync(CADDYFILE, 'utf-8');

  it.each([
    ['Strict-Transport-Security', /Strict-Transport-Security\s+"max-age=\d+/],
    [
      'Content-Security-Policy con frame-ancestors none',
      /Content-Security-Policy\s+"[^"]*frame-ancestors 'none'/,
    ],
    ['X-Content-Type-Options nosniff', /X-Content-Type-Options\s+"nosniff"/],
    ['sin el header Server', /-Server/],
  ])('%s', (_nombre, patron) => {
    expect(texto).toMatch(patron);
  });
});

// --- Logs (CLAUDE.md §6): ningún logger.* del backend loguea el contenido de una conversación. ---

const SRC = join(AQUI, '..', '..', 'src');
const PATRON_LOGGER = /\blogger\.(?:info|warn|error|debug)\(\s*\{([^}]*)\}/g;
// Campos que SÍ pueden ir en un log (metadatos, nunca el texto en sí): docs/04 §8.
const CAMPOS_PROHIBIDOS = /\bcontenido\b|\bsalidaLlm\b|\bmensaje\s*:/;

function* archivosTs(dir: string): Generator<string> {
  for (const nombre of readdirSync(dir)) {
    if (nombre.includes('__tests__') || nombre.endsWith('.test.ts')) continue;
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) yield* archivosTs(ruta);
    else if (nombre.endsWith('.ts')) yield ruta;
  }
}

describe('ningún logger.*(...) del backend incluye el contenido de una conversación (docs/04 §8)', () => {
  it('sólo metadatos (conversacionId, latencia, tokens, resultado de validación)', () => {
    const hallazgos: string[] = [];
    for (const archivo of archivosTs(SRC)) {
      const texto = readFileSync(archivo, 'utf-8');
      for (const m of texto.matchAll(PATRON_LOGGER)) {
        if (m[1] && CAMPOS_PROHIBIDOS.test(m[1])) hallazgos.push(`${archivo}: ${m[0]}`);
      }
    }
    expect(hallazgos).toEqual([]);
  });
});
