import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { bloqueosAgenda, configuracionTaller, titularidades, turnos } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearCliente,
  crearSubsistema,
  crearTitularidad,
  crearTurno,
  crearUsuario,
  crearVehiculo,
} from '../factories';
import { AHORA, crearAgenda, crearClienteConVehiculo, DOMINGO, LUNES, local, MARTES } from './escenario';

let ahora = AHORA;
let app: Express;
let agenda: Awaited<ReturnType<typeof crearAgenda>>;
let admin: ReturnType<typeof conSesion>;
let disponibilidad: ReturnType<typeof conSesion>;

type Sesion = ReturnType<typeof conSesion>;

const sesionDe = async (email: string): Promise<Sesion> =>
  conSesion(app, await tokenDe(app, email), 'turnos');
const comoMecanico = async () => sesionDe((await crearCuentaEmpleado('MECANICO')).usuario.email);

const rango = (desde: string, hasta: string, fecha = LUNES) => ({
  inicio: local(fecha, desde),
  fin: local(fecha, hasta),
});
const iso = (fecha: string, hhmm: string) => local(fecha, hhmm).toISOString();

async function guardado(id: number) {
  const [fila] = await db.select().from(turnos).where(eq(turnos.id, id));
  if (!fila) throw new Error(`No existe el turno ${id}.`);
  return fila;
}

beforeEach(async () => {
  ahora = AHORA;
  app = appDeTest({}, () => ahora);
  agenda = await crearAgenda({ puestos: 2, duracionMin: 60 });
  const token = await tokenDe(app, (await crearCuentaEmpleado('ADMIN')).usuario.email);
  admin = conSesion(app, token, 'turnos');
  disponibilidad = conSesion(app, token, 'disponibilidad');
});

/** Un turno ya cargado en la base, sin pasar por la API. */
const turnoBase = (cambios: Partial<typeof turnos.$inferInsert> = {}) =>
  crearTurno({ puestoId: agenda.puestos[0]?.id, rango: rango('09:00', '10:00'), ...cambios });

describe('permisos de /api/v1/turnos', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/turnos')).status).toBe(401);
    expect((await request(app).post('/api/v1/turnos').send({})).status).toBe(401);
  });

  it('un MECANICO lee la agenda pero no reserva ni ejecuta comandos', async () => {
    const turno = await turnoBase();
    const mecanico = await comoMecanico();

    expect((await mecanico.get()).status).toBe(200);
    expect((await mecanico.get(`/${turno.id}`)).status).toBe(200);
    expect((await mecanico.post('', {})).status).toBe(403);
    for (const comando of ['confirmar', 'cancelar', 'marcar-ausente', 'reprogramar']) {
      expect((await mecanico.post(`/${turno.id}/${comando}`, {})).status).toBe(403);
    }
  });

  it('un CLIENTE no confirma, no reprograma ni marca ausentes', async () => {
    const { usuario, cliente, vehiculo } = await crearClienteConVehiculo();
    const turno = await turnoBase({ clienteId: cliente.id, vehiculoId: vehiculo.id });
    const sesion = await sesionDe(usuario.email);

    for (const comando of ['confirmar', 'marcar-ausente', 'reprogramar']) {
      expect((await sesion.post(`/${turno.id}/${comando}`, {})).status).toBe(403);
    }
  });
});

describe('alta en el mostrador (ADMIN)', () => {
  it('crea el turno confirmado en el primer puesto, con la duración del subsistema', async () => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
      motivo: ' Ruido al frenar ',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      estado: 'CONFIRMADO',
      origen: 'MOSTRADOR',
      inicio: iso(LUNES, '09:00'),
      fin: iso(LUNES, '10:00'),
      motivo: 'Ruido al frenar',
      expiraEn: null,
      triajeId: null,
      puesto: { id: agenda.puestos[0]?.id, codigo: 'E1', nombre: 'Elevador 1' },
      subsistema: { id: agenda.subsistema.id },
      vehiculo: { id: vehiculo.id, patente: vehiculo.patente },
      cliente: { id: cliente.id, nombre: cliente.nombre },
    });
  });

  it('un horario ocupado en el primer puesto pasa al segundo, y sin puestos libres responde 409', async () => {
    const a = await crearClienteConVehiculo();
    const b = await crearClienteConVehiculo();
    const c = await crearClienteConVehiculo();
    const reservar = (c: typeof a) =>
      admin.post('', {
        clienteId: c.cliente.id,
        vehiculoId: c.vehiculo.id,
        subsistemaId: agenda.subsistema.id,
        inicio: iso(LUNES, '09:00'),
      });

    const primero = await reservar(a);
    const segundo = await reservar(b);
    const tercero = await reservar(c);

    expect(primero.body.puesto.codigo).toBe('E1');
    expect(segundo.body.puesto.codigo).toBe('E2');
    expect(tercero.status).toBe(409);
    expect(tercero.body.code).toBe('TURNO_SUPERPUESTO');
  });

  it('reserva en el puesto que el mostrador eligió si está libre, y si no, en otro', async () => {
    const a = await crearClienteConVehiculo();
    const b = await crearClienteConVehiculo();
    const [e1, e2] = agenda.puestos;
    const reservar = (c: typeof a, puestoId: number | undefined) =>
      admin.post('', {
        clienteId: c.cliente.id,
        vehiculoId: c.vehiculo.id,
        subsistemaId: agenda.subsistema.id,
        inicio: iso(LUNES, '09:00'),
        puestoId,
      });

    const elegido = await reservar(a, e2?.id);
    const ocupado = await reservar(b, e2?.id);

    expect(elegido.status).toBe(201);
    expect(elegido.body.puesto.codigo).toBe('E2');
    // E2 ya no está libre a esa hora: el turno entra en E1, que sí lo está.
    expect(ocupado.status).toBe(201);
    expect(ocupado.body.puesto.id).toBe(e1?.id);
  });

  it('un puesto fuera del rango de la base responde 400, no 500', async () => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
      puestoId: 99_999,
    });

    expect(res.status).toBe(400);
  });

  it('sin clienteId responde 400', async () => {
    const { vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
    });

    expect(res.status).toBe(400);
    expect(res.body.details).toEqual([{ campo: 'body.clienteId', mensaje: 'Elegí el cliente del turno.' }]);
  });

  it('un vehículo que no es del cliente responde 422', async () => {
    const dueño = await crearClienteConVehiculo();
    const otro = await crearCliente();

    const res = await admin.post('', {
      clienteId: otro.id,
      vehiculoId: dueño.vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
    });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VEHICULO_NO_ES_DEL_CLIENTE');
    expect(await db.select().from(turnos)).toHaveLength(0);
  });

  it('un vehículo transferido ya no es del titular anterior', async () => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();
    const nuevo = await crearCliente();
    await db
      .update(titularidades)
      .set({ hasta: '2030-01-02' })
      .where(eq(titularidades.vehiculoId, vehiculo.id));
    await crearTitularidad({ vehiculoId: vehiculo.id, clienteId: nuevo.id, desde: '2030-01-02' });

    const alAnterior = await admin.post('', {
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
    });
    const alNuevo = await admin.post('', {
      clienteId: nuevo.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
    });

    expect(alAnterior.status).toBe(422);
    expect(alNuevo.status).toBe(201);
  });
});

describe('pedido de un cliente por la web', () => {
  it('queda pre-reservado con vencimiento y a su nombre, sin importar el clienteId del body', async () => {
    const { usuario, cliente, vehiculo } = await crearClienteConVehiculo();
    const otro = await crearCliente();
    const sesion = await sesionDe(usuario.email);

    const res = await sesion.post('', {
      clienteId: otro.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '10:00'),
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      estado: 'PRE_RESERVADO',
      origen: 'WEB_CLIENTE',
      cliente: { id: cliente.id },
      // 24 h de la configuración por defecto, desde el "ahora" fijado.
      expiraEn: new Date(AHORA.getTime() + 24 * 3_600_000).toISOString(),
    });
    expect((await guardado(res.body.id)).creadoPor).toBe(usuario.id);
  });

  it('el cliente no elige puesto: el puestoId del body se ignora', async () => {
    const { usuario, vehiculo } = await crearClienteConVehiculo();
    const sesion = await sesionDe(usuario.email);

    const res = await sesion.post('', {
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '10:00'),
      puestoId: agenda.puestos[1]?.id,
    });

    expect(res.status).toBe(201);
    expect(res.body.puesto.id).toBe(agenda.puestos[0]?.id);
  });

  it('un vehículo ajeno responde 404, igual que uno inexistente, y no reserva nada', async () => {
    const { usuario } = await crearClienteConVehiculo();
    const ajeno = await crearClienteConVehiculo();
    const sesion = await sesionDe(usuario.email);
    const pedir = (vehiculoId: number) =>
      sesion.post('', { vehiculoId, subsistemaId: agenda.subsistema.id, inicio: iso(LUNES, '10:00') });

    const delOtro = await pedir(ajeno.vehiculo.id);
    const inexistente = await pedir(99_999);

    expect(delOtro.status).toBe(404);
    expect(inexistente.status).toBe(404);
    expect(delOtro.body).toEqual(inexistente.body);
    expect(await db.select().from(turnos)).toHaveLength(0);
  });

  it('un vehículo sin titular vigente (transferido) tampoco es suyo', async () => {
    const { usuario, cliente, vehiculo } = await crearClienteConVehiculo();
    const sesion = await sesionDe(usuario.email);
    await db
      .update(titularidades)
      .set({ hasta: '2030-01-02' })
      .where(eq(titularidades.clienteId, cliente.id));

    const res = await sesion.post('', {
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '10:00'),
    });

    expect(res.status).toBe(404);
  });
});

describe('horarios que no se pueden reservar', () => {
  async function reservar(inicio: string) {
    const { cliente, vehiculo } = await crearClienteConVehiculo();
    return admin.post('', {
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio,
    });
  }

  it.each([
    ['fuera de la grilla', iso(LUNES, '09:15')],
    ['antes de abrir', iso(LUNES, '07:00')],
    ['en la pausa del mediodía', iso(LUNES, '12:30')],
    ['que se pasa del cierre de la franja', iso(LUNES, '11:30')],
    ['después de cerrar', iso(LUNES, '18:00')],
    ['de un día cerrado', iso(DOMINGO, '09:00')],
    ['en el pasado', iso('2030-01-03', '09:00')],
  ])('un horario %s responde 409 TURNO_SUPERPUESTO', async (_caso, inicio) => {
    const res = await reservar(inicio);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('TURNO_SUPERPUESTO');
    expect(await db.select().from(turnos)).toHaveLength(0);
  });

  it('un horario dentro de la anticipación mínima responde 409', async () => {
    ahora = local(LUNES, '08:10');

    expect((await reservar(iso(LUNES, '10:00'))).status).toBe(409);
    expect((await reservar(iso(LUNES, '10:30'))).status).toBe(201);
  });

  it('un horario más allá del horizonte responde 409', async () => {
    await db.update(configuracionTaller).set({ horizonteAgendaDias: 2 }).where(eq(configuracionTaller.id, 1));

    expect((await reservar(iso(LUNES, '09:00'))).status).toBe(409);
  });

  it('un horario bloqueado responde 409', async () => {
    const usuario = await crearUsuario();
    await db
      .insert(bloqueosAgenda)
      .values({ rango: rango('08:00', '12:00'), motivo: 'Mantenimiento', creadoPor: usuario.id });

    expect((await reservar(iso(LUNES, '09:00'))).status).toBe(409);
    expect((await reservar(iso(LUNES, '14:00'))).status).toBe(201);
  });

  it('el último horario de la franja entra', async () => {
    expect((await reservar(iso(LUNES, '11:00'))).status).toBe(201);
  });

  it('una pre-reserva vencida no bloquea el horario: se expira y se reserva', async () => {
    const vencida = await turnoBase({
      estado: 'PRE_RESERVADO',
      expiraEn: new Date(AHORA.getTime() - 1),
      rango: rango('09:00', '10:00'),
    });
    await crearTurno({ puestoId: agenda.puestos[1]?.id, rango: rango('09:00', '10:00') });

    const res = await reservar(iso(LUNES, '09:00'));

    expect(res.status).toBe(201);
    expect(res.body.puesto.codigo).toBe('E1');
    expect((await guardado(vencida.id)).estado).toBe('EXPIRADO');
  });

  it('un subsistema inexistente o desactivado responde 404', async () => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();
    const inactivo = await crearSubsistema({ activo: false });
    const pedir = (subsistemaId: number) =>
      admin.post('', {
        clienteId: cliente.id,
        vehiculoId: vehiculo.id,
        subsistemaId,
        inicio: iso(LUNES, '09:00'),
      });

    expect((await pedir(9_999)).status).toBe(404);
    expect((await pedir(inactivo.id)).status).toBe(404);
  });

  it('un subsistema fuera del rango de la base responde 400, no 500', async () => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      subsistemaId: 40_000,
      inicio: iso(LUNES, '09:00'),
    });

    expect(res.status).toBe(400);
  });

  it.each([
    ['un inicio sin offset', { inicio: '2030-01-07T09:00:00' }],
    ['un inicio que no es una fecha', { inicio: 'mañana' }],
    ['un motivo de más de 500 caracteres', { motivo: 'x'.repeat(501) }],
    ['un vehículo inválido', { vehiculoId: 0 }],
  ])('rechaza %s con 400', async (_caso, cambios) => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      clienteId: cliente.id,
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
      ...cambios,
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDACION');
  });
});

describe('consulta de turnos', () => {
  it('lista con paginación, ordenado por inicio, con los datos del puesto, vehículo y cliente', async () => {
    const tarde = await turnoBase({ rango: rango('14:00', '15:00') });
    const temprano = await turnoBase({ rango: rango('08:00', '09:00') });

    const res = await admin.get();

    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 50, total: 2 });
    expect(res.body.data.map((t: { id: number }) => t.id)).toEqual([temprano.id, tarde.id]);
    expect(res.body.data[0]).toEqual({
      id: temprano.id,
      estado: 'CONFIRMADO',
      origen: 'MOSTRADOR',
      inicio: iso(LUNES, '08:00'),
      fin: iso(LUNES, '09:00'),
      motivo: null,
      expiraEn: null,
      puesto: { id: agenda.puestos[0]?.id, codigo: 'E1', nombre: 'Elevador 1' },
      subsistema: null,
      vehiculo: { id: temprano.vehiculoId, patente: expect.any(String), marca: 'Ford', modelo: 'Fiesta' },
      cliente: { id: temprano.clienteId, nombre: expect.any(String), apellido: null },
      triajeId: null,
      severidad: null,
      confianza: null,
      resumenTecnico: null,
      creadoEn: expect.any(String),
      actualizadoEn: expect.any(String),
    });
  });

  it('pagina y ordena en sentido inverso', async () => {
    const [a, b, c] = [
      await turnoBase({ rango: rango('08:00', '09:00') }),
      await turnoBase({ rango: rango('09:00', '10:00') }),
      await turnoBase({ rango: rango('10:00', '11:00') }),
    ];

    const pagina = await admin.get('?page=2&pageSize=2&orden=desc');

    expect(pagina.body.meta).toEqual({ page: 2, pageSize: 2, total: 3 });
    expect(pagina.body.data.map((t: { id: number }) => t.id)).toEqual([a.id]);
    const primera = await admin.get('?pageSize=2&orden=desc');
    expect(primera.body.data.map((t: { id: number }) => t.id)).toEqual([c.id, b.id]);
  });

  it('filtra por estado (uno o varios), puesto y vehículo', async () => {
    const pre = await turnoBase({
      estado: 'PRE_RESERVADO',
      expiraEn: new Date(AHORA.getTime() + 3_600_000),
      rango: rango('08:00', '09:00'),
    });
    const conf = await turnoBase({ rango: rango('09:00', '10:00') });
    const otroPuesto = await crearTurno({
      puestoId: agenda.puestos[1]?.id,
      rango: rango('08:00', '09:00'),
      estado: 'CANCELADO',
    });
    const ids = (res: request.Response) => res.body.data.map((t: { id: number }) => t.id);

    expect(ids(await admin.get('?estado=PRE_RESERVADO'))).toEqual([pre.id]);
    expect(ids(await admin.get('?estado=PRE_RESERVADO,CONFIRMADO'))).toEqual([pre.id, conf.id]);
    expect(ids(await admin.get(`?puestoId=${agenda.puestos[1]?.id}`))).toEqual([otroPuesto.id]);
    expect(ids(await admin.get(`?vehiculoId=${conf.vehiculoId}`))).toEqual([conf.id]);
    expect(ids(await admin.get(`?clienteId=${conf.clienteId}`))).toEqual([conf.id]);
  });

  it('filtra por días locales, con el último día incluido', async () => {
    const lunes = await turnoBase({ rango: rango('09:00', '10:00') });
    const martes = await turnoBase({ rango: rango('09:00', '10:00', MARTES) });
    const ids = (res: request.Response) => res.body.data.map((t: { id: number }) => t.id);

    expect(ids(await admin.get(`?desde=${LUNES}&hasta=${LUNES}`))).toEqual([lunes.id]);
    expect(ids(await admin.get(`?desde=${LUNES}&hasta=${MARTES}`))).toEqual([lunes.id, martes.id]);
    expect(ids(await admin.get(`?desde=${MARTES}`))).toEqual([martes.id]);
    expect(ids(await admin.get(`?hasta=${LUNES}`))).toEqual([lunes.id]);
  });

  it('una pre-reserva vencida se muestra ya como EXPIRADO', async () => {
    await turnoBase({ estado: 'PRE_RESERVADO', expiraEn: new Date(AHORA.getTime() - 1) });

    expect((await admin.get()).body.data[0].estado).toBe('EXPIRADO');
  });

  it('un CLIENTE sólo ve sus turnos, aunque pida los de otro', async () => {
    const yo = await crearClienteConVehiculo();
    const otro = await crearClienteConVehiculo();
    const mio = await turnoBase({
      clienteId: yo.cliente.id,
      vehiculoId: yo.vehiculo.id,
      rango: rango('08:00', '09:00'),
    });
    await turnoBase({
      clienteId: otro.cliente.id,
      vehiculoId: otro.vehiculo.id,
      rango: rango('09:00', '10:00'),
    });
    const sesion = await sesionDe(yo.usuario.email);

    const propios = await sesion.get();
    const pidiendoAjenos = await sesion.get(`?clienteId=${otro.cliente.id}`);

    expect(propios.body.data.map((t: { id: number }) => t.id)).toEqual([mio.id]);
    expect(propios.body.meta.total).toBe(1);
    expect(pidiendoAjenos.body.data.map((t: { id: number }) => t.id)).toEqual([mio.id]);
  });

  it('un turno por id: el ADMIN ve cualquiera y el CLIENTE sólo los suyos (el ajeno es 404)', async () => {
    const yo = await crearClienteConVehiculo();
    const otro = await crearClienteConVehiculo();
    const mio = await turnoBase({
      clienteId: yo.cliente.id,
      vehiculoId: yo.vehiculo.id,
      rango: rango('08:00', '09:00'),
    });
    const ajeno = await turnoBase({
      clienteId: otro.cliente.id,
      vehiculoId: otro.vehiculo.id,
      rango: rango('09:00', '10:00'),
    });
    const sesion = await sesionDe(yo.usuario.email);

    expect((await admin.get(`/${ajeno.id}`)).status).toBe(200);
    expect((await sesion.get(`/${mio.id}`)).body.id).toBe(mio.id);
    const delOtro = await sesion.get(`/${ajeno.id}`);
    const inexistente = await sesion.get('/99999');
    expect(delOtro.status).toBe(404);
    expect(delOtro.body).toEqual(inexistente.body);
  });

  it('un id inválido responde 400 y los filtros inválidos también', async () => {
    expect((await admin.get('/abc')).status).toBe(400);
    expect((await admin.get('?estado=PENDIENTE')).status).toBe(400);
    expect((await admin.get('?pageSize=500')).status).toBe(400);
  });
});

describe('confirmar', () => {
  it('pasa una pre-reserva a confirmada y deja de vencer', async () => {
    const pre = await turnoBase({ estado: 'PRE_RESERVADO', expiraEn: new Date(AHORA.getTime() + 3_600_000) });

    const res = await admin.post(`/${pre.id}/confirmar`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ estado: 'CONFIRMADO', expiraEn: null });
    expect((await guardado(pre.id)).estado).toBe('CONFIRMADO');
  });

  it.each(['CONFIRMADO', 'INGRESADO', 'COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO'] as const)(
    'un turno %s no se puede confirmar',
    async (estado) => {
      const turno = await turnoBase({ estado });

      const res = await admin.post(`/${turno.id}/confirmar`);

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
      expect((await guardado(turno.id)).estado).toBe(estado);
    },
  );

  it('una pre-reserva vencida ya no se puede confirmar, aunque el job no la haya expirado', async () => {
    const vencida = await turnoBase({ estado: 'PRE_RESERVADO', expiraEn: new Date(AHORA.getTime() - 1) });

    const res = await admin.post(`/${vencida.id}/confirmar`);

    expect(res.status).toBe(422);
    expect((await guardado(vencida.id)).estado).toBe('EXPIRADO');
  });

  it('un turno inexistente responde 404 y un id inválido, 400', async () => {
    expect((await admin.post('/99999/confirmar')).status).toBe(404);
    expect((await admin.post('/abc/confirmar')).status).toBe(400);
  });
});

describe('cancelar', () => {
  it.each([
    [
      'una pre-reserva',
      { estado: 'PRE_RESERVADO' as const, expiraEn: new Date(AHORA.getTime() + 3_600_000) },
    ],
    ['un turno confirmado', { estado: 'CONFIRMADO' as const }],
  ])('el ADMIN cancela %s y el hueco vuelve a ofrecerse', async (_caso, cambios) => {
    const turno = await turnoBase(cambios);

    const res = await admin.post(`/${turno.id}/cancelar`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('CANCELADO');
    const franjas = await disponibilidad.get(`?desde=${LUNES}&subsistemaId=${agenda.subsistema.id}`);
    expect(franjas.body.find((f: { inicio: string }) => f.inicio === iso(LUNES, '09:00')).puestosLibres).toBe(
      2,
    );
  });

  it.each(['INGRESADO', 'COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO'] as const)(
    'un turno %s no se puede cancelar',
    async (estado) => {
      const turno = await turnoBase({ estado });

      const res = await admin.post(`/${turno.id}/cancelar`);

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    },
  );

  describe('un CLIENTE', () => {
    it('cancela su turno con más anticipación que el mínimo', async () => {
      const yo = await crearClienteConVehiculo();
      const turno = await turnoBase({ clienteId: yo.cliente.id, vehiculoId: yo.vehiculo.id });
      const sesion = await sesionDe(yo.usuario.email);

      const res = await sesion.post(`/${turno.id}/cancelar`);

      expect(res.status).toBe(200);
      expect(res.body.estado).toBe('CANCELADO');
    });

    it('cancela justo en el límite del plazo, y un instante después ya no', async () => {
      const yo = await crearClienteConVehiculo();
      const sesion = await sesionDe(yo.usuario.email);
      const nuevo = () =>
        turnoBase({ clienteId: yo.cliente.id, vehiculoId: yo.vehiculo.id, rango: rango('09:00', '10:00') });

      // Anticipación mínima por defecto: 2 h. El turno empieza a las 09:00.
      const enElLimite = await nuevo();
      ahora = local(LUNES, '07:00');
      expect((await sesion.post(`/${enElLimite.id}/cancelar`)).status).toBe(200);

      const pasado = await turnoBase({
        clienteId: yo.cliente.id,
        vehiculoId: yo.vehiculo.id,
        rango: rango('10:00', '11:00'),
      });
      ahora = new Date(local(LUNES, '08:00').getTime() + 1);
      const res = await sesion.post(`/${pasado.id}/cancelar`);

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('CANCELACION_FUERA_DE_PLAZO');
      expect((await guardado(pasado.id)).estado).toBe('CONFIRMADO');
    });

    it('fuera de plazo no cancela, pero el ADMIN sí', async () => {
      const yo = await crearClienteConVehiculo();
      const turno = await turnoBase({ clienteId: yo.cliente.id, vehiculoId: yo.vehiculo.id });
      ahora = local(LUNES, '08:30');
      const sesion = await sesionDe(yo.usuario.email);

      expect((await sesion.post(`/${turno.id}/cancelar`)).status).toBe(422);
      expect((await admin.post(`/${turno.id}/cancelar`)).status).toBe(200);
    });

    it('el plazo sale de la configuración', async () => {
      const yo = await crearClienteConVehiculo();
      const turno = await turnoBase({ clienteId: yo.cliente.id, vehiculoId: yo.vehiculo.id });
      await db
        .update(configuracionTaller)
        .set({ anticipacionMinimaMin: 0 })
        .where(eq(configuracionTaller.id, 1));
      ahora = local(LUNES, '08:59');

      expect((await (await sesionDe(yo.usuario.email)).post(`/${turno.id}/cancelar`)).status).toBe(200);
    });

    it('un turno ajeno responde 404, igual que uno inexistente', async () => {
      const yo = await crearClienteConVehiculo();
      const otro = await crearClienteConVehiculo();
      const ajeno = await turnoBase({ clienteId: otro.cliente.id, vehiculoId: otro.vehiculo.id });
      const sesion = await sesionDe(yo.usuario.email);

      const delOtro = await sesion.post(`/${ajeno.id}/cancelar`);
      const inexistente = await sesion.post('/99999/cancelar');

      expect(delOtro.status).toBe(404);
      expect(delOtro.body).toEqual(inexistente.body);
      expect((await guardado(ajeno.id)).estado).toBe('CONFIRMADO');
    });

    it('un turno que ya no está activo responde 422', async () => {
      const yo = await crearClienteConVehiculo();
      const turno = await turnoBase({
        clienteId: yo.cliente.id,
        vehiculoId: yo.vehiculo.id,
        estado: 'INGRESADO',
      });

      expect((await (await sesionDe(yo.usuario.email)).post(`/${turno.id}/cancelar`)).status).toBe(422);
    });
  });
});

describe('marcar ausente', () => {
  it('marca ausente un turno confirmado cuya hora ya llegó', async () => {
    const turno = await turnoBase();
    ahora = local(LUNES, '09:05');

    const res = await admin.post(`/${turno.id}/marcar-ausente`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('AUSENTE');
  });

  it('no se puede antes de la hora del turno', async () => {
    const turno = await turnoBase();
    ahora = new Date(local(LUNES, '09:00').getTime() - 1);

    const res = await admin.post(`/${turno.id}/marcar-ausente`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('TURNO_NO_COMENZO');
    expect((await guardado(turno.id)).estado).toBe('CONFIRMADO');
  });

  it('desde justo la hora de inicio sí', async () => {
    const turno = await turnoBase();
    ahora = local(LUNES, '09:00');

    expect((await admin.post(`/${turno.id}/marcar-ausente`)).status).toBe(200);
  });

  it.each(['PRE_RESERVADO', 'INGRESADO', 'COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO'] as const)(
    'un turno %s no se marca ausente',
    async (estado) => {
      const turno = await turnoBase({
        estado,
        ...(estado === 'PRE_RESERVADO' ? { expiraEn: new Date('2099-01-01') } : {}),
      });
      ahora = local(LUNES, '12:00');

      const res = await admin.post(`/${turno.id}/marcar-ausente`);

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    },
  );
});

describe('reprogramar', () => {
  const mover = (id: number, inicio: string) => admin.post(`/${id}/reprogramar`, { inicio });

  it('mueve el turno a otro horario, con su misma duración y su mismo puesto si sigue libre', async () => {
    const turno = await turnoBase();

    const res = await mover(turno.id, iso(LUNES, '14:00'));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      estado: 'CONFIRMADO',
      inicio: iso(LUNES, '14:00'),
      fin: iso(LUNES, '15:00'),
      puesto: { id: agenda.puestos[0]?.id },
    });
    expect((await guardado(turno.id)).rango.inicio).toEqual(local(LUNES, '14:00'));
  });

  it('puede correrse a un horario que pisa el suyo: no se bloquea a sí mismo', async () => {
    const turno = await turnoBase({ rango: rango('09:00', '10:00') });
    // Un solo puesto libre por turno de 60 min: el corrimiento de 30 min se pisa con su propio lugar.
    await crearTurno({ puestoId: agenda.puestos[1]?.id, rango: rango('08:00', '12:00') });

    const res = await mover(turno.id, iso(LUNES, '09:30'));

    expect(res.status).toBe(200);
    expect(res.body.puesto.id).toBe(agenda.puestos[0]?.id);
    expect(res.body.inicio).toBe(iso(LUNES, '09:30'));
  });

  it('pasa a otro puesto cuando el suyo está ocupado en el horario nuevo', async () => {
    const turno = await turnoBase({ rango: rango('09:00', '10:00') });
    await crearTurno({ puestoId: agenda.puestos[0]?.id, rango: rango('14:00', '15:00') });

    const res = await mover(turno.id, iso(LUNES, '14:00'));

    expect(res.status).toBe(200);
    expect(res.body.puesto.id).toBe(agenda.puestos[1]?.id);
  });

  it('sin puestos libres en el horario nuevo responde 409 y el turno no se mueve', async () => {
    const turno = await turnoBase({ rango: rango('09:00', '10:00') });
    await crearTurno({ puestoId: agenda.puestos[0]?.id, rango: rango('14:00', '15:00') });
    await crearTurno({ puestoId: agenda.puestos[1]?.id, rango: rango('14:00', '15:00') });

    const res = await mover(turno.id, iso(LUNES, '14:00'));

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('TURNO_SUPERPUESTO');
    expect((await guardado(turno.id)).rango.inicio).toEqual(local(LUNES, '09:00'));
  });

  it.each([
    ['fuera de la grilla', iso(LUNES, '09:15')],
    ['de un día cerrado', iso(DOMINGO, '09:00')],
    ['en el pasado', iso('2030-01-03', '09:00')],
    ['que se pasa del cierre', iso(LUNES, '11:30')],
  ])('un horario nuevo %s responde 409', async (_caso, inicio) => {
    const turno = await turnoBase();

    expect((await mover(turno.id, inicio)).status).toBe(409);
  });

  it('una pre-reserva sigue pre-reservada y conserva su vencimiento', async () => {
    const vence = new Date(AHORA.getTime() + 3_600_000);
    const pre = await turnoBase({ estado: 'PRE_RESERVADO', expiraEn: vence });

    const res = await mover(pre.id, iso(LUNES, '14:00'));

    expect(res.body).toMatchObject({ estado: 'PRE_RESERVADO', expiraEn: vence.toISOString() });
  });

  it.each(['INGRESADO', 'COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO'] as const)(
    'un turno %s no se reprograma',
    async (estado) => {
      const turno = await turnoBase({ estado });

      const res = await mover(turno.id, iso(LUNES, '14:00'));

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    },
  );

  it('un turno inexistente responde 404 y un cuerpo inválido, 400', async () => {
    const turno = await turnoBase();

    expect((await mover(99_999, iso(LUNES, '14:00'))).status).toBe(404);
    expect((await admin.post(`/${turno.id}/reprogramar`, { inicio: 'mañana' })).status).toBe(400);
    expect((await admin.post(`/${turno.id}/reprogramar`, {})).status).toBe(400);
  });

  it('mantiene la duración original aunque el subsistema haya cambiado', async () => {
    const turno = await turnoBase({ rango: rango('09:00', '11:00') });

    const res = await mover(turno.id, iso(LUNES, '14:00'));

    expect(res.body.fin).toBe(iso(LUNES, '16:00'));
  });
});

describe('máquina de estados de punta a punta', () => {
  it('pre-reservado → confirmado → ausente, y de ahí no sale', async () => {
    const { usuario, cliente, vehiculo } = await crearClienteConVehiculo();
    const pedido = await (await sesionDe(usuario.email)).post('', {
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso(LUNES, '09:00'),
    });
    expect(pedido.body.estado).toBe('PRE_RESERVADO');
    expect(pedido.body.cliente.id).toBe(cliente.id);

    expect((await admin.post(`/${pedido.body.id}/confirmar`)).body.estado).toBe('CONFIRMADO');
    ahora = local(LUNES, '09:30');
    expect((await admin.post(`/${pedido.body.id}/marcar-ausente`)).body.estado).toBe('AUSENTE');
    for (const comando of ['confirmar', 'cancelar', 'marcar-ausente']) {
      expect((await admin.post(`/${pedido.body.id}/${comando}`)).status).toBe(422);
    }
    expect((await admin.post(`/${pedido.body.id}/reprogramar`, { inicio: iso(LUNES, '14:00') })).status).toBe(
      422,
    );
  });

  it('el turno de otra persona no cambia con los comandos de un cliente', async () => {
    const yo = await crearClienteConVehiculo();
    const otro = await crearVehiculo();
    await crearTitularidad({ vehiculoId: otro.id });
    const ajeno = await turnoBase({ vehiculoId: otro.id });
    const sesion = await sesionDe(yo.usuario.email);

    await sesion.post(`/${ajeno.id}/cancelar`);

    expect((await guardado(ajeno.id)).estado).toBe('CONFIRMADO');
  });
});
