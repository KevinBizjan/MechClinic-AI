import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { horariosHabiles } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';

let app: Express;
let admin: ReturnType<typeof conSesion>;

const como = async (cuenta: Promise<{ usuario: { email: string } }>) =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), 'horarios-habiles');

const franja = (diaSemana: number, horaDesde: string, horaHasta: string) => ({
  diaSemana,
  horaDesde,
  horaHasta,
});

beforeEach(async () => {
  app = appDeTest();
  admin = await como(crearCuentaEmpleado('ADMIN'));
});

describe('permisos de /api/v1/horarios-habiles', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/horarios-habiles')).status).toBe(401);
  });

  it('un CLIENTE no accede a nada', async () => {
    const cliente = await como(crearCuentaCliente());

    expect((await cliente.get()).status).toBe(403);
    expect((await cliente.post('', franja(1, '08:00', '12:00'))).status).toBe(403);
  });

  it('un MECANICO lee pero no agrega ni quita franjas', async () => {
    const [guardada] = await db
      .insert(horariosHabiles)
      .values(franja(1, '08:00', '12:00'))
      .returning();
    const id = guardada?.id;
    const mecanico = await como(crearCuentaEmpleado('MECANICO'));

    expect((await mecanico.get()).status).toBe(200);
    expect((await mecanico.post('', franja(2, '08:00', '12:00'))).status).toBe(403);
    expect((await mecanico.delete(`/${id}`)).status).toBe(403);
  });
});

describe('alta de una franja', () => {
  it('guarda la franja y la devuelve con la hora en HH:MM', async () => {
    const res = await admin.post('', franja(1, '08:00', '12:00'));

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject(franja(1, '08:00', '12:00'));
  });

  it('un día admite varias franjas (turno cortado)', async () => {
    expect((await admin.post('', franja(1, '08:00', '12:00'))).status).toBe(201);
    expect((await admin.post('', franja(1, '14:00', '18:00'))).status).toBe(201);
  });

  it('acepta una franja que cierra a las 24:00', async () => {
    const res = await admin.post('', franja(5, '20:00', '24:00'));

    expect(res.status).toBe(201);
    expect(res.body.horaHasta).toBe('24:00');
  });

  it('acepta franjas pegadas y el mismo horario en otro día', async () => {
    await admin.post('', franja(1, '08:00', '12:00'));

    expect((await admin.post('', franja(1, '12:00', '14:00'))).status).toBe(201);
    expect((await admin.post('', franja(2, '08:00', '12:00'))).status).toBe(201);
  });

  it.each([
    ['igual', franja(1, '08:00', '12:00')],
    ['con la misma apertura', franja(1, '08:00', '09:00')],
    ['que pisa el final', franja(1, '11:00', '13:00')],
    ['que pisa el principio', franja(1, '07:00', '09:00')],
    ['que la contiene', franja(1, '07:00', '13:00')],
    ['que queda adentro', franja(1, '09:00', '10:00')],
  ])('una franja %s de otra del mismo día responde 422', async (_caso, nueva) => {
    await admin.post('', franja(1, '08:00', '12:00'));

    const res = await admin.post('', nueva);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('FRANJA_SOLAPADA');
    expect((await admin.get()).body).toHaveLength(1);
  });

  it('dos altas simultáneas de la misma franja dejan una sola', async () => {
    const resultados = await Promise.all([
      admin.post('', franja(3, '08:00', '12:00')),
      admin.post('', franja(3, '08:00', '12:00')),
    ]);

    expect(resultados.map((r) => r.status).sort()).toEqual([201, 422]);
    expect((await admin.get()).body).toHaveLength(1);
  });

  it.each([
    ['un cierre igual a la apertura', franja(1, '08:00', '08:00')],
    ['un cierre anterior a la apertura', franja(1, '12:00', '08:00')],
    ['una hora inválida', franja(1, '8:00', '12:00')],
    ['el día 0', franja(0, '08:00', '12:00')],
    ['el día 8', franja(8, '08:00', '12:00')],
    ['un cuerpo vacío', {}],
  ])('rechaza %s con 400', async (_caso, cuerpo) => {
    const res = await admin.post('', cuerpo);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDACION');
  });
});

describe('listado de franjas', () => {
  it('va de lunes a domingo y, dentro de cada día, por hora de apertura', async () => {
    await admin.post('', franja(2, '14:00', '18:00'));
    await admin.post('', franja(1, '14:00', '18:00'));
    await admin.post('', franja(2, '08:00', '12:00'));
    await admin.post('', franja(1, '08:00', '12:00'));

    const res = await admin.get();

    expect(
      res.body.map((f: { diaSemana: number; horaDesde: string }) => `${f.diaSemana} ${f.horaDesde}`),
    ).toEqual(['1 08:00', '1 14:00', '2 08:00', '2 14:00']);
  });
});

describe('baja de una franja', () => {
  it('la quita con 204 y libera el hueco', async () => {
    const { body } = await admin.post('', franja(1, '08:00', '12:00'));

    expect((await admin.delete(`/${body.id}`)).status).toBe(204);
    expect((await admin.get()).body).toHaveLength(0);
    expect((await admin.post('', franja(1, '09:00', '10:00'))).status).toBe(201);
  });

  it('una franja inexistente responde 404 y un id inválido, 400', async () => {
    expect((await admin.delete('/999')).status).toBe(404);
    expect((await admin.delete('/abc')).status).toBe(400);
    expect((await admin.delete('/40000')).status).toBe(400);
  });
});
