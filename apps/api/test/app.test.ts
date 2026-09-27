import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { appDeTest } from './app';

const REQUEST_ID = 'x-request-id';

describe('crearApp', () => {
  it.each(['/api/health', '/api/ready'])('GET %s responde ok con un X-Request-Id', async (ruta) => {
    const res = await request(appDeTest()).get(ruta);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers[REQUEST_ID]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('GET /api/ready responde 503 BD_NO_DISPONIBLE si la base no responde', async () => {
    const app = appDeTest({ verificarBase: () => Promise.reject(new Error('connect ECONNREFUSED')) });
    const res = await request(app).get('/api/ready');
    expect(res.status).toBe(503);
    expect(res.body).toEqual({
      status: 503,
      code: 'BD_NO_DISPONIBLE',
      message: 'La base de datos no responde.',
      details: null,
    });
  });

  it('una ruta inexistente da 404 con el formato estándar', async () => {
    const res = await request(appDeTest()).get('/api/nada');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      status: 404,
      code: 'NO_ENCONTRADO',
      message: 'No existe la ruta GET /api/nada.',
      details: null,
    });
    expect(res.headers[REQUEST_ID]).toBeDefined();
  });

  it('reutiliza un X-Request-Id entrante válido y reemplaza uno inválido', async () => {
    const app = appDeTest();
    const valido = await request(app).get('/api/health').set('X-Request-Id', 'caddy-1234abcd');
    expect(valido.headers[REQUEST_ID]).toBe('caddy-1234abcd');

    const invalido = await request(app).get('/api/health').set('X-Request-Id', 'no valido; con espacios');
    expect(invalido.headers[REQUEST_ID]).not.toBe('no valido; con espacios');
    expect(invalido.headers[REQUEST_ID]).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('un JSON mal formado da 400 JSON_INVALIDO', async () => {
    const res = await request(appDeTest())
      .post('/api/v1/cualquiera')
      .set('Content-Type', 'application/json')
      .send('{"nombre": ');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('JSON_INVALIDO');
  });

  it('un body de más de 100 kb da 413 CUERPO_DEMASIADO_GRANDE', async () => {
    const res = await request(appDeTest())
      .post('/api/v1/cualquiera')
      .send({ texto: 'x'.repeat(101 * 1024) });
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('CUERPO_DEMASIADO_GRANDE');
  });

  it('agrega los headers de seguridad de helmet', async () => {
    const res = await request(appDeTest()).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('el límite general no cuenta los healthchecks', async () => {
    const res = await request(appDeTest()).get('/api/health');
    expect(res.headers.ratelimit).toBeUndefined();
    const v1 = await request(appDeTest()).get('/api/v1/nada');
    expect(v1.headers.ratelimit).toMatch(/"300-in-1min"/);
  });
});
