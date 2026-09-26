import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { crearApp } from '../src/app';
import { crearContenedor } from '../src/container';

// Con el contenedor real: /api/ready hace el SELECT 1 contra taller_test.
const app = crearApp(crearContenedor(pino({ level: 'silent' })));

describe('salud de la API', () => {
  it.each(['/api/health', '/api/ready'])('GET %s → 200 con X-Request-Id', async (ruta) => {
    const res = await request(app).get(ruta);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
    expect(res.headers['x-request-id']).toBeDefined();
  });
});
