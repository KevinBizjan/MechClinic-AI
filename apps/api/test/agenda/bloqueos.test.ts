import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { bloqueosAgenda } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearCliente, crearConfiguracion, crearPuesto, crearTurno, crearVehiculo } from '../factories';

let app: Express;
let admin: ReturnType<typeof conSesion>;
let adminUsuarioId: number;

const como = async (cuenta: Promise<{ usuario: { email: string } }>) =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), 'bloqueos');

const rango = (inicio: string, fin: string) => ({ inicio: new Date(inicio), fin: new Date(fin) });

// Buenos Aires es UTC−3 todo el año: la medianoche local es 03:00 UTC.
const DIA_8 = rango('2030-01-08T03:00:00Z', '2030-01-09T03:00:00Z');

async function crearBloqueo(datos: Partial<typeof bloqueosAgenda.$inferInsert> = {}) {
  const [fila] = await db
    .insert(bloqueosAgenda)
    .values({ rango: DIA_8, motivo: 'Feriado', creadoPor: adminUsuarioId, ...datos })
    .returning();
  if (!fila) throw new Error('No se creó el bloqueo de prueba.');
  return fila;
}

beforeEach(async () => {
  app = appDeTest();
  await crearConfiguracion();
  const { usuario } = await crearCuentaEmpleado('ADMIN');
  adminUsuarioId = usuario.id;
  admin = conSesion(app, await tokenDe(app, usuario.email), 'bloqueos');
});

describe('permisos de /api/v1/bloqueos', () => {
  const alta = { motivo: 'Feriado', desde: '2030-01-08', hasta: '2030-01-08' };

  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/bloqueos')).status).toBe(401);
  });

  it('un CLIENTE no accede a nada', async () => {
    const cliente = await como(crearCuentaCliente());

    expect((await cliente.get()).status).toBe(403);
    expect((await cliente.post('', alta)).status).toBe(403);
  });

  it('un MECANICO lee pero no crea, previsualiza ni quita bloqueos', async () => {
    const bloqueo = await crearBloqueo();
    const mecanico = await como(crearCuentaEmpleado('MECANICO'));

    expect((await mecanico.get()).status).toBe(200);
    expect((await mecanico.post('', alta)).status).toBe(403);
    expect((await mecanico.post('/vista-previa', alta)).status).toBe(403);
    expect((await mecanico.delete(`/${bloqueo.id}`)).status).toBe(403);
  });
});

describe('alta de un bloqueo', () => {
  it('un día completo va de la medianoche local a la siguiente, con el último día incluido', async () => {
    const res = await admin.post('', {
      motivo: 'Feriado nacional',
      desde: '2030-01-08',
      hasta: '2030-01-10',
    });

    expect(res.status).toBe(201);
    expect(res.body.bloqueo).toMatchObject({
      puestoId: null,
      inicio: '2030-01-08T03:00:00.000Z',
      fin: '2030-01-11T03:00:00.000Z',
      motivo: 'Feriado nacional',
      creadoPor: adminUsuarioId,
    });
    expect(res.body.turnosAfectados).toEqual([]);
  });

  it('un tramo del día se guarda en el instante indicado, sea cual sea el offset', async () => {
    const puesto = await crearPuesto();

    const res = await admin.post('', {
      puestoId: puesto.id,
      motivo: 'Mantenimiento de la fosa',
      inicio: '2030-01-08T08:00:00-03:00',
      fin: '2030-01-08T13:00:00Z',
    });

    expect(res.status).toBe(201);
    expect(res.body.bloqueo).toMatchObject({
      puestoId: puesto.id,
      inicio: '2030-01-08T11:00:00.000Z',
      fin: '2030-01-08T13:00:00.000Z',
    });
  });

  it('usa la zona horaria de la configuración para los días completos', async () => {
    const { configuracionTaller } = await import('../../src/db/schema');
    const { eq } = await import('drizzle-orm');
    await db
      .update(configuracionTaller)
      .set({ zonaHoraria: 'America/New_York' })
      .where(eq(configuracionTaller.id, 1));

    const res = await admin.post('', { motivo: 'Feriado', desde: '2030-01-08', hasta: '2030-01-08' });

    // Enero en Nueva York es UTC−5.
    expect(res.body.bloqueo).toMatchObject({
      inicio: '2030-01-08T05:00:00.000Z',
      fin: '2030-01-09T05:00:00.000Z',
    });
  });

  it('un puesto inexistente responde 422', async () => {
    const res = await admin.post('', {
      puestoId: 999,
      motivo: 'X',
      desde: '2030-01-08',
      hasta: '2030-01-08',
    });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REFERENCIA_INVALIDA');
  });

  it.each([
    ['sin ningún límite', { motivo: 'X' }],
    [
      'mezclando horas y días',
      { motivo: 'X', inicio: '2030-01-08T08:00:00Z', fin: '2030-01-08T10:00:00Z', desde: '2030-01-08' },
    ],
    [
      'con un fin anterior al inicio',
      { motivo: 'X', inicio: '2030-01-08T10:00:00Z', fin: '2030-01-08T08:00:00Z' },
    ],
    ['con el último día antes del primero', { motivo: 'X', desde: '2030-01-09', hasta: '2030-01-08' }],
    ['sin motivo', { desde: '2030-01-08', hasta: '2030-01-08' }],
    [
      'con un puesto fuera del rango de la base',
      { motivo: 'X', puestoId: 40_000, desde: '2030-01-08', hasta: '2030-01-08' },
    ],
    [
      'con un puesto que no es un número',
      { motivo: 'X', puestoId: 'E1', desde: '2030-01-08', hasta: '2030-01-08' },
    ],
  ])('rechaza un bloqueo %s con 400', async (_caso, cuerpo) => {
    const res = await admin.post('', cuerpo);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDACION');
  });
});

describe('turnos afectados por un bloqueo', () => {
  async function turnoEn(puestoId: number, inicio: string, fin: string, datos = {}) {
    const cliente = await crearCliente({ nombre: 'Lucía', apellido: 'Pérez' });
    const vehiculo = await crearVehiculo({ marca: 'Ford', modelo: 'Fiesta' });
    const turno = await crearTurno({
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      puestoId,
      rango: rango(inicio, fin),
      ...datos,
    });
    return { turno, cliente, vehiculo };
  }
  const DIA = { motivo: 'Feriado', desde: '2030-01-08', hasta: '2030-01-08' };

  it('la respuesta lista los turnos activos del taller que caen dentro del bloqueo', async () => {
    const puesto = await crearPuesto({ codigo: 'E1', nombre: 'Elevador 1' });
    const { turno, cliente, vehiculo } = await turnoEn(
      puesto.id,
      '2030-01-08T17:00:00Z',
      '2030-01-08T18:00:00Z',
    );

    const res = await admin.post('', DIA);

    expect(res.status).toBe(201);
    expect(res.body.turnosAfectados).toEqual([
      {
        id: turno.id,
        estado: 'CONFIRMADO',
        inicio: '2030-01-08T17:00:00.000Z',
        fin: '2030-01-08T18:00:00.000Z',
        puesto: { id: puesto.id, codigo: 'E1', nombre: 'Elevador 1' },
        vehiculo: { id: vehiculo.id, patente: vehiculo.patente, marca: 'Ford', modelo: 'Fiesta' },
        cliente: { id: cliente.id, nombre: 'Lucía', apellido: 'Pérez' },
      },
    ]);
  });

  it('el bloqueo se crea aunque haya turnos adentro: no los cancela ni los mueve', async () => {
    const puesto = await crearPuesto();
    const { turno } = await turnoEn(puesto.id, '2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z');

    await admin.post('', DIA);

    expect(await db.select().from(bloqueosAgenda)).toHaveLength(1);
    const { turnos } = await import('../../src/db/schema');
    const { eq } = await import('drizzle-orm');
    const [guardado] = await db.select().from(turnos).where(eq(turnos.id, turno.id));
    expect(guardado?.estado).toBe('CONFIRMADO');
  });

  it('lista los turnos de varios puestos, ordenados por inicio', async () => {
    const e1 = await crearPuesto({ codigo: 'E1' });
    const e2 = await crearPuesto({ codigo: 'E2' });
    const tarde = await turnoEn(e1.id, '2030-01-08T18:00:00Z', '2030-01-08T19:00:00Z');
    const temprano = await turnoEn(e2.id, '2030-01-08T12:00:00Z', '2030-01-08T13:00:00Z');

    const res = await admin.post('', DIA);

    expect(res.body.turnosAfectados.map((t: { id: number }) => t.id)).toEqual([
      temprano.turno.id,
      tarde.turno.id,
    ]);
  });

  it('un bloqueo de un puesto sólo afecta a los turnos de ese puesto', async () => {
    const e1 = await crearPuesto({ codigo: 'E1' });
    const e2 = await crearPuesto({ codigo: 'E2' });
    const propio = await turnoEn(e1.id, '2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z');
    await turnoEn(e2.id, '2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z');

    const res = await admin.post('', { ...DIA, puestoId: e1.id });

    expect(res.body.turnosAfectados.map((t: { id: number }) => t.id)).toEqual([propio.turno.id]);
  });

  it.each(['PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO'] as const)(
    'un turno %s cuenta como afectado',
    async (estado) => {
      const puesto = await crearPuesto();
      await turnoEn(puesto.id, '2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z', {
        estado,
        ...(estado === 'PRE_RESERVADO' ? { expiraEn: new Date('2099-01-01T00:00:00Z') } : {}),
      });

      expect((await admin.post('', DIA)).body.turnosAfectados).toHaveLength(1);
    },
  );

  it.each(['CANCELADO', 'COMPLETADO', 'AUSENTE', 'EXPIRADO'] as const)(
    'un turno %s no cuenta',
    async (estado) => {
      const puesto = await crearPuesto();
      await turnoEn(puesto.id, '2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z', { estado });

      expect((await admin.post('', DIA)).body.turnosAfectados).toEqual([]);
    },
  );

  it('una pre-reserva vencida no cuenta aunque el job todavía no la haya expirado', async () => {
    const puesto = await crearPuesto();
    await turnoEn(puesto.id, '2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z', {
      estado: 'PRE_RESERVADO',
      expiraEn: new Date('2020-01-01T00:00:00Z'),
    });

    expect((await admin.post('', DIA)).body.turnosAfectados).toEqual([]);
  });

  it('un turno que sólo roza el bloqueo (queda pegado) no cuenta; uno que lo pisa un poco, sí', async () => {
    const puesto = await crearPuesto();
    // El bloqueo va de 13:00 a 15:00 UTC.
    await turnoEn(puesto.id, '2030-01-08T12:00:00Z', '2030-01-08T13:00:00Z');
    await turnoEn(puesto.id, '2030-01-08T15:00:00Z', '2030-01-08T16:00:00Z');
    const pisa = await turnoEn(puesto.id, '2030-01-08T14:30:00Z', '2030-01-08T15:00:00Z');

    const res = await admin.post('', {
      motivo: 'Mantenimiento',
      inicio: '2030-01-08T13:00:00Z',
      fin: '2030-01-08T15:00:00Z',
    });

    expect(res.body.turnosAfectados.map((t: { id: number }) => t.id)).toEqual([pisa.turno.id]);
  });

  it('un turno de otro día no cuenta', async () => {
    const puesto = await crearPuesto();
    await turnoEn(puesto.id, '2030-01-09T17:00:00Z', '2030-01-09T18:00:00Z');

    expect((await admin.post('', DIA)).body.turnosAfectados).toEqual([]);
  });
});

describe('vista previa de un bloqueo', () => {
  const DIA = { motivo: 'Feriado', desde: '2030-01-08', hasta: '2030-01-08' };

  it('devuelve el rango y los turnos afectados sin guardar nada', async () => {
    const puesto = await crearPuesto();
    const cliente = await crearCliente();
    const vehiculo = await crearVehiculo();
    const turno = await crearTurno({
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      puestoId: puesto.id,
      rango: rango('2030-01-08T17:00:00Z', '2030-01-08T18:00:00Z'),
    });

    const res = await admin.post('/vista-previa', DIA);

    expect(res.status).toBe(200);
    expect(res.body.inicio).toBe('2030-01-08T03:00:00.000Z');
    expect(res.body.fin).toBe('2030-01-09T03:00:00.000Z');
    expect(res.body.turnosAfectados.map((t: { id: number }) => t.id)).toEqual([turno.id]);
    expect(await db.select().from(bloqueosAgenda)).toHaveLength(0);
  });

  it('valida el cuerpo igual que el alta', async () => {
    expect((await admin.post('/vista-previa', { motivo: 'X' })).status).toBe(400);
  });
});

describe('listado de bloqueos', () => {
  it('sin filtros trae los que siguen vigentes o son futuros, por orden de inicio', async () => {
    const pasado = await crearBloqueo({ rango: rango('2020-01-08T03:00:00Z', '2020-01-09T03:00:00Z') });
    const lejano = await crearBloqueo({ rango: rango('2031-01-08T03:00:00Z', '2031-01-09T03:00:00Z') });
    const cercano = await crearBloqueo({ rango: rango('2030-01-08T03:00:00Z', '2030-01-09T03:00:00Z') });

    const res = await admin.get();

    const ids = res.body.map((b: { id: number }) => b.id);
    expect(ids).toEqual([cercano.id, lejano.id]);
    expect(ids).not.toContain(pasado.id);
  });

  it('desde y hasta acotan por días locales, con el último día incluido', async () => {
    const dia8 = await crearBloqueo({ rango: rango('2030-01-08T03:00:00Z', '2030-01-09T03:00:00Z') });
    const dia9 = await crearBloqueo({ rango: rango('2030-01-09T03:00:00Z', '2030-01-10T03:00:00Z') });
    await crearBloqueo({ rango: rango('2030-01-10T03:00:00Z', '2030-01-11T03:00:00Z') });

    const res = await admin.get('?desde=2030-01-08&hasta=2030-01-09');

    expect(res.body.map((b: { id: number }) => b.id)).toEqual([dia8.id, dia9.id]);
  });

  it('un bloqueo que termina justo cuando empieza el rango no entra', async () => {
    await crearBloqueo({ rango: rango('2030-01-07T03:00:00Z', '2030-01-08T03:00:00Z') });

    expect((await admin.get('?desde=2030-01-08&hasta=2030-01-08')).body).toEqual([]);
  });

  it('con un puesto trae los suyos más los de todo el taller', async () => {
    const e1 = await crearPuesto();
    const e2 = await crearPuesto();
    const global = await crearBloqueo();
    const propio = await crearBloqueo({ puestoId: e1.id });
    await crearBloqueo({ puestoId: e2.id });

    const res = await admin.get(`?puestoId=${e1.id}&desde=2030-01-01`);

    expect(res.body.map((b: { id: number }) => b.id).sort()).toEqual([global.id, propio.id].sort());
  });

  it('un filtro inválido responde 400', async () => {
    expect((await admin.get('?desde=ayer')).status).toBe(400);
    expect((await admin.get('?desde=2030-01-09&hasta=2030-01-08')).status).toBe(400);
  });

  it('devuelve el bloqueo con el contrato del DTO', async () => {
    const puesto = await crearPuesto();
    const bloqueo = await crearBloqueo({ puestoId: puesto.id, motivo: 'Mantenimiento' });

    const [dto] = (await admin.get('?desde=2030-01-01')).body;

    expect(dto).toMatchObject({
      id: bloqueo.id,
      puestoId: puesto.id,
      inicio: '2030-01-08T03:00:00.000Z',
      fin: '2030-01-09T03:00:00.000Z',
      motivo: 'Mantenimiento',
      creadoPor: adminUsuarioId,
    });
  });
});

describe('baja de un bloqueo', () => {
  it('lo quita con 204', async () => {
    const bloqueo = await crearBloqueo();

    expect((await admin.delete(`/${bloqueo.id}`)).status).toBe(204);
    expect(await db.select().from(bloqueosAgenda)).toHaveLength(0);
  });

  it('uno inexistente responde 404 y un id inválido, 400', async () => {
    expect((await admin.delete('/999')).status).toBe(404);
    expect((await admin.delete('/abc')).status).toBe(400);
  });
});
