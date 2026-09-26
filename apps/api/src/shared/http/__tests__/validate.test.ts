import express from 'express';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { crearLoggerHttp } from '../../logger';
import { errorHandler } from '../error-handler';
import { validate } from '../validate';

const esquemas = {
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: z.object({ page: z.coerce.number().int().min(1).default(1), q: z.string().trim().optional() }),
  body: z.object({ nombre: z.string().trim().min(1), cantidad: z.number().int().default(1) }),
};

function crearAppDePrueba() {
  const app = express();
  app.use(crearLoggerHttp(pino({ level: 'silent' })));
  app.use(express.json());
  app.post('/items/:id', validate(esquemas), (req, res) => {
    // Los tipos salen de los schemas: `id` y `page` ya son números.
    const id: number = req.params.id;
    const page: number = req.query.page;
    res.json({ id, page, q: req.query.q, body: req.body });
  });
  app.get('/solo-query', validate({ query: esquemas.query }), (req, res) => {
    res.json({ page: req.query.page });
  });
  app.use(errorHandler);
  return app;
}

describe('validate', () => {
  it('deja en req los datos parseados, normalizados y con sus defaults', async () => {
    const res = await request(crearAppDePrueba())
      .post('/items/7?q=%20frenos%20')
      .send({ nombre: '  Pastillas  ' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: 7, page: 1, q: 'frenos', body: { nombre: 'Pastillas', cantidad: 1 } });
  });

  it('reemplaza req.query aunque en Express 5 sea un getter', async () => {
    const res = await request(crearAppDePrueba()).get('/solo-query?page=3');
    expect(res.body).toEqual({ page: 3 });
  });

  it('responde 400 VALIDACION con un error por campo de params, query y body', async () => {
    const res = await request(crearAppDePrueba()).post('/items/abc?page=0').send({ cantidad: 1.5 });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ status: 400, code: 'VALIDACION' });
    const campos = res.body.details.map((d: { campo: string }) => d.campo);
    expect(campos).toEqual(['params.id', 'query.page', 'body.nombre', 'body.cantidad']);
    for (const detalle of res.body.details) expect(detalle.mensaje).toEqual(expect.any(String));
  });

  it('no llega al handler si la validación falla', async () => {
    const res = await request(crearAppDePrueba()).get('/solo-query?page=-1');
    expect(res.status).toBe(400);
  });
});
