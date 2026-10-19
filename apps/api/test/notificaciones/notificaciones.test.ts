import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { notificaciones } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';

let app: Express;

const sesionDe = async (email: string) => conSesion(app, await tokenDe(app, email), 'notificaciones');

async function crearNotificacion(usuarioId: number, datos: Partial<typeof notificaciones.$inferInsert> = {}) {
  const [fila] = await db
    .insert(notificaciones)
    .values({
      usuarioId,
      tipo: 'turno.confirmado',
      titulo: 'Turno confirmado',
      cuerpo: 'Tu turno quedó confirmado.',
      ...datos,
    })
    .returning();
  if (!fila) throw new Error('No se creó la notificación de prueba.');
  return fila;
}

const minutosAtras = (minutos: number) => new Date(Date.now() - minutos * 60_000);

beforeEach(() => {
  app = appDeTest();
});

describe('GET /api/v1/notificaciones', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/notificaciones')).status).toBe(401);
  });

  it.each(['ADMIN', 'MECANICO', 'CLIENTE'] as const)(
    'un %s ve las suyas, de la más nueva a la más vieja',
    async (rol) => {
      const cuenta = rol === 'CLIENTE' ? await crearCuentaCliente() : await crearCuentaEmpleado(rol);
      const otro = await crearCuentaCliente();
      const vieja = await crearNotificacion(cuenta.usuario.id, {
        creadoEn: minutosAtras(30),
        titulo: 'Vieja',
      });
      const nueva = await crearNotificacion(cuenta.usuario.id, {
        creadoEn: minutosAtras(5),
        titulo: 'Nueva',
      });
      await crearNotificacion(otro.usuario.id, { titulo: 'De otro' });

      const res = await (await sesionDe(cuenta.usuario.email)).get();

      expect(res.status).toBe(200);
      expect(res.body.data.map((n: { id: number }) => n.id)).toEqual([nueva.id, vieja.id]);
      expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 2, noLeidas: 2 });
    },
  );

  it('devuelve cada notificación con el contrato del DTO, sin el dueño', async () => {
    const { usuario } = await crearCuentaCliente();
    const fila = await crearNotificacion(usuario.id, { ruta: '/cliente/turnos' });

    const [dto] = (await (await sesionDe(usuario.email)).get()).body.data;

    expect(dto).toEqual({
      id: fila.id,
      tipo: 'turno.confirmado',
      titulo: 'Turno confirmado',
      cuerpo: 'Tu turno quedó confirmado.',
      ruta: '/cliente/turnos',
      leidaEn: null,
      creadoEn: expect.any(String),
    });
  });

  it('soloNoLeidas filtra las ya leídas pero el total de no leídas sigue siendo el de la campana', async () => {
    const { usuario } = await crearCuentaCliente();
    await crearNotificacion(usuario.id, { leidaEn: new Date() });
    const sinLeer = await crearNotificacion(usuario.id);
    const sesion = await sesionDe(usuario.email);

    const todas = await sesion.get();
    const soloSinLeer = await sesion.get('?soloNoLeidas=true');

    expect(todas.body.meta).toMatchObject({ total: 2, noLeidas: 1 });
    expect(soloSinLeer.body.data.map((n: { id: number }) => n.id)).toEqual([sinLeer.id]);
    expect(soloSinLeer.body.meta).toMatchObject({ total: 1, noLeidas: 1 });
  });

  it('pagina', async () => {
    const { usuario } = await crearCuentaCliente();
    const creadas = [];
    for (let i = 0; i < 3; i++)
      creadas.push(await crearNotificacion(usuario.id, { creadoEn: minutosAtras(10 - i) }));
    const sesion = await sesionDe(usuario.email);

    const primera = await sesion.get('?pageSize=2');
    const segunda = await sesion.get('?pageSize=2&page=2');

    expect(primera.body.data.map((n: { id: number }) => n.id)).toEqual([creadas[2]?.id, creadas[1]?.id]);
    expect(segunda.body.data.map((n: { id: number }) => n.id)).toEqual([creadas[0]?.id]);
    expect(segunda.body.meta).toEqual({ page: 2, pageSize: 2, total: 3, noLeidas: 3 });
  });

  it('sin notificaciones devuelve una lista vacía', async () => {
    const { usuario } = await crearCuentaCliente();

    const res = await (await sesionDe(usuario.email)).get();

    expect(res.body).toEqual({ data: [], meta: { page: 1, pageSize: 20, total: 0, noLeidas: 0 } });
  });

  it.each(['?soloNoLeidas=quizas', '?pageSize=500', '?page=0'])(
    'rechaza el filtro %s con 400',
    async (filtro) => {
      const { usuario } = await crearCuentaCliente();

      expect((await (await sesionDe(usuario.email)).get(filtro)).status).toBe(400);
    },
  );
});

describe('POST /api/v1/notificaciones/:id/leer', () => {
  it('la marca como leída y baja el contador de la campana', async () => {
    const { usuario } = await crearCuentaCliente();
    const fila = await crearNotificacion(usuario.id);
    const sesion = await sesionDe(usuario.email);

    const res = await sesion.post(`/${fila.id}/leer`);

    expect(res.status).toBe(200);
    expect(res.body.leidaEn).toEqual(expect.any(String));
    expect((await sesion.get()).body.meta.noLeidas).toBe(0);
  });

  it('es idempotente: una ya leída conserva su fecha original', async () => {
    const { usuario } = await crearCuentaCliente();
    const fila = await crearNotificacion(usuario.id);
    const sesion = await sesionDe(usuario.email);

    const primera = await sesion.post(`/${fila.id}/leer`);
    await new Promise((resolver) => setTimeout(resolver, 20));
    const segunda = await sesion.post(`/${fila.id}/leer`);

    expect(segunda.status).toBe(200);
    expect(segunda.body.leidaEn).toBe(primera.body.leidaEn);
  });

  it('la de otro usuario responde 404, igual que una inexistente, y no la toca', async () => {
    const yo = await crearCuentaCliente();
    const otro = await crearCuentaCliente();
    const ajena = await crearNotificacion(otro.usuario.id);
    const sesion = await sesionDe(yo.usuario.email);

    const delOtro = await sesion.post(`/${ajena.id}/leer`);
    const inexistente = await sesion.post('/99999/leer');

    expect(delOtro.status).toBe(404);
    expect(delOtro.body).toEqual(inexistente.body);
    expect((await (await sesionDe(otro.usuario.email)).get()).body.meta.noLeidas).toBe(1);
  });

  it('un id inválido responde 400 y sin token, 401', async () => {
    const { usuario } = await crearCuentaCliente();

    expect((await (await sesionDe(usuario.email)).post('/abc/leer')).status).toBe(400);
    expect((await request(app).post('/api/v1/notificaciones/1/leer')).status).toBe(401);
  });
});

describe('POST /api/v1/notificaciones/leer-todas', () => {
  it('marca todas las propias sin leer, devuelve cuántas eran y no toca las de otros', async () => {
    const yo = await crearCuentaCliente();
    const otro = await crearCuentaCliente();
    await crearNotificacion(yo.usuario.id);
    await crearNotificacion(yo.usuario.id);
    await crearNotificacion(yo.usuario.id, { leidaEn: new Date() });
    await crearNotificacion(otro.usuario.id);
    const sesion = await sesionDe(yo.usuario.email);

    const res = await sesion.post('/leer-todas');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ marcadas: 2 });
    expect((await sesion.get()).body.meta.noLeidas).toBe(0);
    expect((await (await sesionDe(otro.usuario.email)).get()).body.meta.noLeidas).toBe(1);
  });

  it('la segunda vez ya no hay nada que marcar', async () => {
    const { usuario } = await crearCuentaCliente();
    await crearNotificacion(usuario.id);
    const sesion = await sesionDe(usuario.email);

    await sesion.post('/leer-todas');

    expect((await sesion.post('/leer-todas')).body).toEqual({ marcadas: 0 });
  });

  it('sin token responde 401', async () => {
    expect((await request(app).post('/api/v1/notificaciones/leer-todas')).status).toBe(401);
  });
});
