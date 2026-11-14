import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { appDeTest } from './app';

// Deploy de un único servicio sin Caddy (p. ej. Render free tier): la API sirve también el build de la SPA
// cuando se le pasa `webDistDir` (docs/02 §13 addendum "Deploy gratuito"). Sin esa opción, el comportamiento
// es exactamente el de siempre (ya cubierto por app.test.ts): no se repite acá.

let dist: string;

beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), 'mechclinic-dist-'));
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), '<!doctype html><title>MechClinic</title>');
  writeFileSync(join(dist, 'assets', 'app-abc123.js'), 'console.log("spa")');
});

afterAll(() => {
  rmSync(dist, { recursive: true, force: true });
});

describe('crearApp con webDistDir (deploy de un único servicio)', () => {
  it('una ruta de la SPA (no /api/*) devuelve el index.html, sin cachear', async () => {
    const res = await request(appDeTest({}, undefined, { webDistDir: dist })).get('/cliente/vehiculos');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>MechClinic</title>');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('un asset con hash se sirve con cache inmutable de 1 año', async () => {
    const res = await request(appDeTest({}, undefined, { webDistDir: dist })).get('/assets/app-abc123.js');
    expect(res.status).toBe(200);
    expect(res.text).toBe('console.log("spa")');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('/api/* sigue siendo la API, nunca el fallback de la SPA', async () => {
    const res = await request(appDeTest({}, undefined, { webDistDir: dist })).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('una ruta de la API que no existe sigue dando 404 JSON, no el index.html', async () => {
    const res = await request(appDeTest({}, undefined, { webDistDir: dist })).get('/api/v1/nada');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NO_ENCONTRADO');
  });

  it('"/api" a secas (sin barra) tampoco cae en la SPA: es un 404 JSON de la API', async () => {
    const res = await request(appDeTest({}, undefined, { webDistDir: dist })).get('/api');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NO_ENCONTRADO');
  });

  it('la CSP incluye el origen del almacenamiento cuando se pasa', async () => {
    const res = await request(
      appDeTest({}, undefined, { webDistDir: dist, origenAlmacenamiento: 'https://proyecto.supabase.co' }),
    ).get('/cliente/vehiculos');
    expect(res.headers['content-security-policy']).toContain('https://proyecto.supabase.co');
  });

  it('sin webDistDir, una ruta que no es de la API sigue dando 404 (comportamiento de siempre)', async () => {
    const res = await request(appDeTest()).get('/cliente/vehiculos');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NO_ENCONTRADO');
  });
});
