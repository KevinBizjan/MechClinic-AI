import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { ordenesTrabajo, titularidades, turnos } from '../../src/db/schema';
import { crearClienteConVehiculo } from '../agenda/escenario';
import { appDeTest } from '../app';
import { conSesion, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearCliente,
  crearEmpleado,
  crearOt,
  crearTitularidad,
  crearTurno,
  crearVehiculo,
  dia,
} from '../factories';

let app: Express;
let admin: ReturnType<typeof conSesion>;
let adminUsuarioId: number;

type Sesion = ReturnType<typeof conSesion>;
const sesionDe = async (email: string): Promise<Sesion> =>
  conSesion(app, await tokenDe(app, email), 'ordenes-trabajo');
const comoMecanico = async () => sesionDe((await crearCuentaEmpleado('MECANICO')).usuario.email);

beforeEach(async () => {
  app = appDeTest();
  const { usuario } = await crearCuentaEmpleado('ADMIN');
  adminUsuarioId = usuario.id;
  admin = conSesion(app, await tokenDe(app, usuario.email), 'ordenes-trabajo');
});

async function guardada(id: number) {
  const [fila] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id));
  if (!fila) throw new Error(`No existe la OT ${id}.`);
  return fila;
}

async function turnoGuardado(id: number) {
  const [fila] = await db.select().from(turnos).where(eq(turnos.id, id));
  if (!fila) throw new Error(`No existe el turno ${id}.`);
  return fila;
}

describe('permisos de /api/v1/ordenes-trabajo', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/ordenes-trabajo')).status).toBe(401);
    expect((await request(app).get('/api/v1/ordenes-trabajo/1')).status).toBe(401);
    expect((await request(app).post('/api/v1/ordenes-trabajo').send({})).status).toBe(401);
  });

  it('un MECANICO lee el tablero y el detalle, pero no recibe vehículos', async () => {
    const ot = await crearOt();
    const mecanico = await comoMecanico();

    expect((await mecanico.get()).status).toBe(200);
    expect((await mecanico.get(`/${ot.id}`)).status).toBe(200);
    expect((await mecanico.post('', {})).status).toBe(403);
  });

  it('un CLIENTE no recibe vehículos ni crea OTs, pero ve el detalle de las suyas', async () => {
    const { usuario, cliente, vehiculo } = await crearClienteConVehiculo();
    const ot = await crearOt({ clienteId: cliente.id, vehiculoId: vehiculo.id });
    const sesion = await sesionDe(usuario.email);

    expect((await sesion.post('', {})).status).toBe(403);
    expect((await sesion.get(`/${ot.id}`)).status).toBe(200);
  });

  it('un CLIENTE ve "sus órdenes" en GET / (M5-P8), nunca las de otro cliente', async () => {
    const propia = await crearClienteConVehiculo();
    const otPropia = await crearOt({ clienteId: propia.cliente.id, vehiculoId: propia.vehiculo.id });
    const ajena = await crearClienteConVehiculo();
    await crearOt({ clienteId: ajena.cliente.id, vehiculoId: ajena.vehiculo.id });
    const sesion = await sesionDe(propia.usuario.email);

    const res = await sesion.get();

    expect(res.status).toBe(200);
    expect(res.body.data.map((fila: { id: number }) => fila.id)).toEqual([otPropia.id]);
  });
});

describe('recepción (ADMIN)', () => {
  it('crea la OT en PENDIENTE, con el titular vigente como cliente y el historial de alta', async () => {
    const { cliente, vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      vehiculoId: vehiculo.id,
      kmIngreso: 15_000,
      motivoIngreso: 'Ruido al frenar',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      estado: 'PENDIENTE',
      estadoVisible: 'BORRADOR',
      turnoId: null,
      mecanicoId: null,
      kmIngreso: 15_000,
      motivoIngreso: 'Ruido al frenar',
      vehiculo: { id: vehiculo.id, patente: vehiculo.patente },
      cliente: { id: cliente.id },
      historialEstados: [
        { estadoAnterior: null, estadoNuevo: 'PENDIENTE', usuarioId: adminUsuarioId, nota: null },
      ],
    });
    expect((await guardada(res.body.id)).clienteId).toBe(cliente.id);
  });

  it('un vehículo inexistente responde 404 y no crea nada', async () => {
    const res = await admin.post('', { vehiculoId: 99_999, kmIngreso: 0, motivoIngreso: 'Service' });

    expect(res.status).toBe(404);
    expect(await db.select().from(ordenesTrabajo)).toHaveLength(0);
  });

  it('usa el titular vigente al momento, no el que tenía antes de una transferencia', async () => {
    const { vehiculo } = await crearClienteConVehiculo();
    const nuevoTitular = await crearCliente();
    await db
      .update(titularidades)
      .set({ hasta: '2030-01-02' })
      .where(eq(titularidades.vehiculoId, vehiculo.id));
    await crearTitularidad({ vehiculoId: vehiculo.id, clienteId: nuevoTitular.id, desde: '2030-01-02' });

    const res = await admin.post('', { vehiculoId: vehiculo.id, kmIngreso: 0, motivoIngreso: 'Service' });

    expect(res.status).toBe(201);
    expect(res.body.cliente.id).toBe(nuevoTitular.id);
  });

  describe('kilometraje (S5)', () => {
    it('sin OT previa, cualquier km entra', async () => {
      const { vehiculo } = await crearClienteConVehiculo();

      const res = await admin.post('', { vehiculoId: vehiculo.id, kmIngreso: 0, motivoIngreso: 'Service' });

      expect(res.status).toBe(201);
    });

    it('un km menor al último registrado responde 422 sin el override', async () => {
      const { vehiculo } = await crearClienteConVehiculo();
      await crearOt({
        vehiculoId: vehiculo.id,
        estado: 'ENTREGADO',
        kmIngreso: 50_000,
        ingresadoEn: dia(1),
        finalizadoEn: dia(2),
        entregadoEn: dia(3),
      });

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        kmIngreso: 40_000,
        motivoIngreso: 'Service',
      });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('KM_MENOR');
      expect(res.body.details).toEqual({ ultimoKm: 50_000 });
    });

    it('un km igual o mayor al último entra sin override', async () => {
      const { vehiculo } = await crearClienteConVehiculo();
      await crearOt({
        vehiculoId: vehiculo.id,
        estado: 'ENTREGADO',
        kmIngreso: 50_000,
        ingresadoEn: dia(1),
        finalizadoEn: dia(2),
        entregadoEn: dia(3),
      });

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        kmIngreso: 50_000,
        motivoIngreso: 'Service',
      });

      expect(res.status).toBe(201);
    });

    it('con el override y una nota, acepta el km menor y lo deja en el historial', async () => {
      const { vehiculo } = await crearClienteConVehiculo();
      await crearOt({
        vehiculoId: vehiculo.id,
        estado: 'ENTREGADO',
        kmIngreso: 50_000,
        ingresadoEn: dia(1),
        finalizadoEn: dia(2),
        entregadoEn: dia(3),
      });

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        kmIngreso: 40_000,
        motivoIngreso: 'Service',
        overrideKm: { nota: 'El odómetro se cambió por rotura.' },
      });

      expect(res.status).toBe(201);
      expect(res.body.historialEstados[0]).toMatchObject({ nota: 'El odómetro se cambió por rotura.' });
    });

    it('el override sin nota responde 400', async () => {
      const vehiculo = await crearVehiculo();
      await crearOt({
        vehiculoId: vehiculo.id,
        estado: 'ENTREGADO',
        kmIngreso: 50_000,
        ingresadoEn: dia(1),
        finalizadoEn: dia(2),
        entregadoEn: dia(3),
      });

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        kmIngreso: 40_000,
        motivoIngreso: 'Service',
        overrideKm: { nota: '' },
      });

      expect(res.status).toBe(400);
    });
  });

  describe('vehículo con una OT abierta', () => {
    it.each(['PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO'] as const)(
      'una OT %s impide recibirlo otra vez (409)',
      async (estado) => {
        const { vehiculo } = await crearClienteConVehiculo();
        const fechas =
          estado === 'FINALIZADO' ? { ingresadoEn: dia(1), finalizadoEn: dia(2) } : { ingresadoEn: dia(1) };
        // Mismo km que la OT bloqueante: así el 409 de unicidad no queda tapado por un 422 KM_MENOR.
        await crearOt({ vehiculoId: vehiculo.id, estado, kmIngreso: 0, ...fechas });

        const res = await admin.post('', { vehiculoId: vehiculo.id, kmIngreso: 0, motivoIngreso: 'Service' });

        expect(res.status).toBe(409);
        expect(res.body.code).toBe('OT_ABIERTA');
        expect(
          await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.vehiculoId, vehiculo.id)),
        ).toHaveLength(1);
      },
    );

    it('con la OT anterior ENTREGADO o CANCELADA, se puede recibir de nuevo', async () => {
      const { vehiculo } = await crearClienteConVehiculo();
      await crearOt({
        vehiculoId: vehiculo.id,
        estado: 'ENTREGADO',
        kmIngreso: 0,
        ingresadoEn: dia(1),
        finalizadoEn: dia(2),
        entregadoEn: dia(3),
      });

      const res = await admin.post('', { vehiculoId: vehiculo.id, kmIngreso: 0, motivoIngreso: 'Service' });

      expect(res.status).toBe(201);
    });
  });

  describe('recepción desde un turno', () => {
    it('un turno CONFIRMADO pasa a INGRESADO en la misma transacción', async () => {
      const { cliente, vehiculo } = await crearClienteConVehiculo();
      const turno = await crearTurno({ clienteId: cliente.id, vehiculoId: vehiculo.id });

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        turnoId: turno.id,
        kmIngreso: 0,
        motivoIngreso: 'Service',
      });

      expect(res.status).toBe(201);
      expect(res.body.turnoId).toBe(turno.id);
      expect((await turnoGuardado(turno.id)).estado).toBe('INGRESADO');
    });

    it('un turno que no está CONFIRMADO responde 422 y no crea nada', async () => {
      const { cliente, vehiculo } = await crearClienteConVehiculo();
      const turno = await crearTurno({ clienteId: cliente.id, vehiculoId: vehiculo.id, estado: 'INGRESADO' });

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        turnoId: turno.id,
        kmIngreso: 0,
        motivoIngreso: 'Service',
      });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
      expect(await db.select().from(ordenesTrabajo)).toHaveLength(0);
    });

    it('un turno de otro vehículo responde 422 y no crea nada', async () => {
      const { cliente, vehiculo } = await crearClienteConVehiculo();
      const otro = await crearClienteConVehiculo();
      const turno = await crearTurno({ clienteId: cliente.id, vehiculoId: vehiculo.id });

      const res = await admin.post('', {
        vehiculoId: otro.vehiculo.id,
        turnoId: turno.id,
        kmIngreso: 0,
        motivoIngreso: 'Service',
      });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('TURNO_VEHICULO_DISTINTO');
      expect(await db.select().from(ordenesTrabajo)).toHaveLength(0);
      expect((await turnoGuardado(turno.id)).estado).toBe('CONFIRMADO');
    });

    it('un turno inexistente responde 404', async () => {
      const { vehiculo } = await crearClienteConVehiculo();

      const res = await admin.post('', {
        vehiculoId: vehiculo.id,
        turnoId: 99_999,
        kmIngreso: 0,
        motivoIngreso: 'Service',
      });

      expect(res.status).toBe(404);
    });
  });

  it.each([
    ['sin motivoIngreso', { motivoIngreso: undefined }],
    ['con un km negativo', { kmIngreso: -1 }],
    ['con un vehiculoId inválido', { vehiculoId: 0 }],
  ])('rechaza %s con 400', async (_caso, cambios) => {
    const { vehiculo } = await crearClienteConVehiculo();

    const res = await admin.post('', {
      vehiculoId: vehiculo.id,
      kmIngreso: 0,
      motivoIngreso: 'Service',
      ...cambios,
    });

    expect(res.status).toBe(400);
  });
});

describe('consulta de una OT (GET /:id)', () => {
  it('un CLIENTE sólo ve las suyas; una ajena responde 404, igual que una inexistente', async () => {
    const yo = await crearClienteConVehiculo();
    const otro = await crearClienteConVehiculo();
    const mia = await crearOt({ clienteId: yo.cliente.id, vehiculoId: yo.vehiculo.id });
    const ajena = await crearOt({ clienteId: otro.cliente.id, vehiculoId: otro.vehiculo.id });
    const sesion = await sesionDe(yo.usuario.email);

    expect((await sesion.get(`/${mia.id}`)).body.id).toBe(mia.id);
    const delOtro = await sesion.get(`/${ajena.id}`);
    const inexistente = await sesion.get('/99999');
    expect(delOtro.status).toBe(404);
    expect(delOtro.body).toEqual(inexistente.body);
  });

  it('un ADMIN ve cualquiera', async () => {
    const otro = await crearClienteConVehiculo();
    const ot = await crearOt({ clienteId: otro.cliente.id, vehiculoId: otro.vehiculo.id });

    expect((await admin.get(`/${ot.id}`)).status).toBe(200);
  });

  it('un id inválido responde 400', async () => {
    expect((await admin.get('/abc')).status).toBe(400);
  });
});

describe('tablero (GET /)', () => {
  it('filtra por estado (uno o varios) y por mecánico', async () => {
    const pendiente = await crearOt({ ingresadoEn: dia(1) });
    const enReparacion = await crearOt({ estado: 'EN_REPARACION', ingresadoEn: dia(2) });
    const mecanico = await crearEmpleado();
    const conMecanico = await crearOt({ mecanicoId: mecanico.id, ingresadoEn: dia(3) });
    const ids = (res: request.Response) => res.body.data.map((ot: { id: number }) => ot.id);

    expect(ids(await admin.get('?estado=PENDIENTE'))).toEqual(
      expect.arrayContaining([pendiente.id, conMecanico.id]),
    );
    expect(ids(await admin.get('?estado=EN_REPARACION'))).toEqual([enReparacion.id]);
    expect(ids(await admin.get(`?mecanicoId=${mecanico.id}`))).toEqual([conMecanico.id]);
  });

  it('pagina, de la más reciente a la más antigua, con el estado visible de cada una', async () => {
    const vieja = await crearOt({ ingresadoEn: dia(1) });
    const nueva = await crearOt({ ingresadoEn: dia(2) });

    const res = await admin.get('?pageSize=1');

    expect(res.body.meta).toEqual({ page: 1, pageSize: 1, total: 2 });
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0]).toMatchObject({ id: nueva.id, estadoVisible: 'BORRADOR' });
    const segunda = await admin.get('?page=2&pageSize=1');
    expect(segunda.body.data[0].id).toBe(vieja.id);
  });

  it('una OT CANCELADA no se cuela por error en estados abiertos', async () => {
    await crearOt({ estado: 'CANCELADA', ingresadoEn: dia(1) });
    const abierta = await crearOt({ ingresadoEn: dia(2) });

    const res = await admin.get('?estado=PENDIENTE');

    expect(res.body.data.map((ot: { id: number }) => ot.id)).toEqual([abierta.id]);
  });
});
