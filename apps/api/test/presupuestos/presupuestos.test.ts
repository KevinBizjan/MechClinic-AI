import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { ordenesTrabajo, presupuestos } from '../../src/db/schema';
import { crearClienteConVehiculo } from '../agenda/escenario';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearConfiguracion,
  crearItemPresupuesto,
  crearOt,
  crearPresupuesto,
  crearRenglon,
  crearRepuesto,
  crearSubsistema,
  dia,
} from '../factories';

let app: Express;

type Sesion = ReturnType<typeof conSesion>;
const sesionDe = async (base: string, cuenta: Promise<{ usuario: { email: string } }>): Promise<Sesion> =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), base);

interface ItemEnRespuesta {
  id: number;
  tipo: string;
  repuestoId: number | null;
  descripcion: string;
  cantidad: string;
  precioUnitario: string;
  subtotal: string;
}

interface RenglonEnRespuesta {
  id: number;
  orden: number;
  criticidad: string;
  items: ItemEnRespuesta[];
}

/** El renglón `id` dentro de un `PresupuestoDetalleDTO`. */
const renglonEnRespuesta = (body: { renglones: RenglonEnRespuesta[] }, id: number): RenglonEnRespuesta => {
  const renglon = body.renglones.find((r) => r.id === id);
  if (!renglon) throw new Error(`El renglón ${id} no está en la respuesta.`);
  return renglon;
};

const unicoItem = (renglon: RenglonEnRespuesta): ItemEnRespuesta => {
  const [item] = renglon.items;
  if (!item) throw new Error('El renglón no tiene ítems.');
  return item;
};

const itemPorId = (renglon: RenglonEnRespuesta, id: number): ItemEnRespuesta => {
  const item = renglon.items.find((i) => i.id === id);
  if (!item) throw new Error(`El ítem ${id} no está en el renglón.`);
  return item;
};

beforeEach(async () => {
  app = appDeTest();
  await crearConfiguracion({ tarifaHoraManoObra: '25000.00' });
});

describe('POST /api/v1/ordenes-trabajo/:id/presupuestos (MECANICO)', () => {
  it.each(['PENDIENTE', 'EN_REPARACION'] as const)('crea un borrador para una OT %s', async (estado) => {
    const ot = await crearOt({ estado });
    const mecanico = await sesionDe('ordenes-trabajo', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${ot.id}/presupuestos`, {});

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ otId: ot.id, estado: 'BORRADOR' });
  });

  it('deja la OT sin mecánico a nombre de quien arma el presupuesto, y no pisa a uno ya asignado', async () => {
    const sinMecanico = await crearOt({ estado: 'PENDIENTE' });
    const cuenta = await crearCuentaEmpleado('MECANICO');
    const sesion = conSesion(app, await tokenDe(app, cuenta.usuario.email), 'ordenes-trabajo');

    expect((await sesion.post(`/${sinMecanico.id}/presupuestos`, {})).status).toBe(201);

    const [asignada] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, sinMecanico.id));
    expect(asignada?.mecanicoId).toBe(cuenta.empleado.id);

    const otro = await crearCuentaEmpleado('MECANICO');
    const conOtro = await crearOt({ estado: 'PENDIENTE', mecanicoId: otro.empleado.id });
    expect((await sesion.post(`/${conOtro.id}/presupuestos`, {})).status).toBe(201);

    const [intacta] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, conOtro.id));
    expect(intacta?.mecanicoId).toBe(otro.empleado.id);
  });

  it.each(['ESPERA_REPUESTOS', 'FINALIZADO', 'ENTREGADO', 'CANCELADA'] as const)(
    'no admite presupuesto una OT %s',
    async (estado) => {
      const fechas =
        estado === 'FINALIZADO'
          ? { ingresadoEn: dia(1), finalizadoEn: dia(2) }
          : estado === 'ENTREGADO'
            ? { ingresadoEn: dia(1), finalizadoEn: dia(2), entregadoEn: dia(3) }
            : {};
      const ot = await crearOt({ estado, ...fechas });
      const mecanico = await sesionDe('ordenes-trabajo', crearCuentaEmpleado('MECANICO'));

      const res = await mecanico.post(`/${ot.id}/presupuestos`, {});

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    },
  );

  it('409 si la OT ya tiene un presupuesto en curso', async () => {
    const ot = await crearOt();
    await crearPresupuesto({ otId: ot.id });
    const mecanico = await sesionDe('ordenes-trabajo', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${ot.id}/presupuestos`, {});

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PRESUPUESTO_EN_CURSO');
  });

  it('un ADMIN no puede crearlo; la ruta es de MECANICO', async () => {
    const ot = await crearOt();
    const admin = await sesionDe('ordenes-trabajo', crearCuentaEmpleado('ADMIN'));

    expect((await admin.post(`/${ot.id}/presupuestos`, {})).status).toBe(403);
  });

  it('una OT inexistente responde 404', async () => {
    const mecanico = await sesionDe('ordenes-trabajo', crearCuentaEmpleado('MECANICO'));

    expect((await mecanico.post('/99999/presupuestos', {})).status).toBe(404);
  });
});

describe('GET /api/v1/presupuestos/:id', () => {
  it('un presupuesto sin renglones tiene todos los totales en cero', async () => {
    const presupuesto = await crearPresupuesto();
    const admin = await sesionDe('presupuestos', crearCuentaEmpleado('ADMIN'));

    const res = await admin.get(`/${presupuesto.id}`);

    expect(res.status).toBe(200);
    expect(res.body.renglones).toEqual([]);
    expect(res.body.totales).toEqual({
      totalGeneral: '0.00',
      totalRojo: '0.00',
      totalAmarillo: '0.00',
      totalVerde: '0.00',
      totalRepuestos: '0.00',
      totalManoObra: '0.00',
      totalAprobado: '0.00',
    });
  });

  it('suma los totales de v_presupuesto_totales, con los montos como string', async () => {
    const presupuesto = await crearPresupuesto();
    const rojo = await crearRenglon({
      presupuestoId: presupuesto.id,
      criticidad: 'ROJO',
      decision: 'APROBADO',
    });
    const verde = await crearRenglon({ presupuestoId: presupuesto.id, criticidad: 'VERDE', orden: 2 });
    await crearItemPresupuesto({ renglonId: rojo.id, cantidad: '2.00', precioUnitario: '500.00' });
    await crearItemPresupuesto({ renglonId: verde.id, cantidad: '1.00', precioUnitario: '100.00' });
    const admin = await sesionDe('presupuestos', crearCuentaEmpleado('ADMIN'));

    const res = await admin.get(`/${presupuesto.id}`);

    expect(res.status).toBe(200);
    expect(res.body.totales).toMatchObject({
      totalGeneral: '1100.00',
      totalRojo: '1000.00',
      totalVerde: '100.00',
      totalAprobado: '1000.00',
    });
    expect(typeof res.body.totales.totalGeneral).toBe('string');
  });

  it('un CLIENTE ajeno recibe 404, igual que uno inexistente (CLAUDE.md §6)', async () => {
    const presupuesto = await crearPresupuesto();
    const ajeno = await sesionDe('presupuestos', crearCuentaCliente());

    expect((await ajeno.get(`/${presupuesto.id}`)).status).toBe(404);
  });

  it('el CLIENTE dueño de la OT puede leer su presupuesto', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({ vehiculoId: cuenta.vehiculo.id, clienteId: cuenta.cliente.id });
    const presupuesto = await crearPresupuesto({
      otId: ot.id,
      estado: 'EMITIDO',
      emitidoEn: new Date(),
      validoHasta: '2030-01-17',
    });
    const dueño = await sesionDe('presupuestos', Promise.resolve(cuenta));

    const res = await dueño.get(`/${presupuesto.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: presupuesto.id, otId: ot.id });
  });

  it('un presupuesto inexistente responde 404', async () => {
    const admin = await sesionDe('presupuestos', crearCuentaEmpleado('ADMIN'));

    expect((await admin.get('/99999')).status).toBe(404);
  });
});

describe('renglones (MECANICO, sólo mientras BORRADOR)', () => {
  it('sin orden, va al final; con varios, cada uno respeta su posición', async () => {
    const presupuesto = await crearPresupuesto();
    const subsistema = await crearSubsistema();
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    const crear = (descripcion: string) =>
      mecanico.post(`/${presupuesto.id}/renglones`, {
        descripcion,
        subsistemaId: subsistema.id,
        criticidad: 'AMARILLO',
      });

    const primero = await crear('Pastillas de freno');
    const segundo = await crear('Correa de distribución');

    expect(primero.status).toBe(201);
    expect(renglonEnRespuesta(primero.body, primero.body.renglones[0].id).orden).toBe(1);
    expect(segundo.body.renglones.map((r: { orden: number }) => r.orden)).toEqual([1, 2]);
  });

  it('un orden repetido en el mismo presupuesto responde 409', async () => {
    const presupuesto = await crearPresupuesto();
    const subsistema = await crearSubsistema();
    await crearRenglon({ presupuestoId: presupuesto.id, orden: 1 });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/renglones`, {
      descripcion: 'Otro',
      subsistemaId: subsistema.id,
      criticidad: 'ROJO',
      orden: 1,
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ORDEN_EN_USO');
  });

  it('un subsistema inexistente o desactivado responde 404', async () => {
    const presupuesto = await crearPresupuesto();
    const inactivo = await crearSubsistema({ activo: false });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    const crear = (subsistemaId: number) =>
      mecanico.post(`/${presupuesto.id}/renglones`, { descripcion: 'x', subsistemaId, criticidad: 'VERDE' });

    expect((await crear(9999)).status).toBe(404);
    expect((await crear(inactivo.id)).status).toBe(404);
  });

  it('edita descripción y criticidad; un id ajeno a otro presupuesto responde 404', async () => {
    const presupuesto = await crearPresupuesto();
    const otro = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const editado = await mecanico.patch(`/${presupuesto.id}/renglones/${renglon.id}`, {
      criticidad: 'ROJO',
    });
    expect(editado.status).toBe(200);
    expect(renglonEnRespuesta(editado.body, renglon.id).criticidad).toBe('ROJO');

    const ajeno = await mecanico.patch(`/${otro.id}/renglones/${renglon.id}`, { criticidad: 'VERDE' });
    expect(ajeno.status).toBe(404);
  });

  it('se elimina, y sus ítems se van con él', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.delete(`/${presupuesto.id}/renglones/${renglon.id}`);

    expect(res.status).toBe(200);
    expect(res.body.renglones).toEqual([]);
  });

  it('nada se puede escribir si el presupuesto no está en BORRADOR', async () => {
    const presupuesto = await crearPresupuesto({ estado: 'ANULADO' });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const subsistema = await crearSubsistema();
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const crear = await mecanico.post(`/${presupuesto.id}/renglones`, {
      descripcion: 'x',
      subsistemaId: subsistema.id,
      criticidad: 'VERDE',
    });
    const editar = await mecanico.patch(`/${presupuesto.id}/renglones/${renglon.id}`, { criticidad: 'ROJO' });
    const eliminar = await mecanico.delete(`/${presupuesto.id}/renglones/${renglon.id}`);

    for (const res of [crear, editar, eliminar]) {
      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    }
  });

  it('un ADMIN y un CLIENTE no editan renglones: la ruta es de MECANICO', async () => {
    const presupuesto = await crearPresupuesto();
    const subsistema = await crearSubsistema();
    const admin = await sesionDe('presupuestos', crearCuentaEmpleado('ADMIN'));
    const cliente = await sesionDe('presupuestos', crearCuentaCliente());
    const crear = (sesion: Sesion) =>
      sesion.post(`/${presupuesto.id}/renglones`, {
        descripcion: 'x',
        subsistemaId: subsistema.id,
        criticidad: 'VERDE',
      });

    expect((await crear(admin)).status).toBe(403);
    expect((await crear(cliente)).status).toBe(403);
  });
});

describe('ítems (MECANICO, sólo mientras BORRADOR): precio_unitario siempre snapshot (PR-4)', () => {
  it('MANO_OBRA toma la tarifa vigente; descripción por defecto', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
      tipo: 'MANO_OBRA',
      cantidad: 2,
    });

    expect(res.status).toBe(201);
    const item = unicoItem(renglonEnRespuesta(res.body, renglon.id));
    expect(item).toMatchObject({
      tipo: 'MANO_OBRA',
      repuestoId: null,
      descripcion: 'Mano de obra',
      cantidad: '2.00',
      precioUnitario: '25000.00',
      subtotal: '50000.00',
    });
  });

  it('REPUESTO del catálogo toma descripción y precio del repuesto (snapshot)', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const repuesto = await crearRepuesto({
      descripcion: 'Pastillas delanteras',
      precioReferencia: '5000.00',
    });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
      tipo: 'REPUESTO',
      repuestoId: repuesto.id,
      cantidad: 2,
    });

    expect(res.status).toBe(201);
    const item = unicoItem(renglonEnRespuesta(res.body, renglon.id));
    expect(item).toMatchObject({
      tipo: 'REPUESTO',
      repuestoId: repuesto.id,
      descripcion: 'Pastillas delanteras',
      cantidad: '2.00',
      precioUnitario: '5000.00',
      subtotal: '10000.00',
    });
  });

  it('REPUESTO libre toma la descripción y el precio del body', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
      tipo: 'REPUESTO',
      descripcion: 'Correa genérica',
      precioUnitario: '1200.50',
      cantidad: 1,
    });

    expect(res.status).toBe(201);
    const item = unicoItem(renglonEnRespuesta(res.body, renglon.id));
    expect(item).toMatchObject({
      tipo: 'REPUESTO',
      repuestoId: null,
      descripcion: 'Correa genérica',
      precioUnitario: '1200.50',
    });
  });

  it('un REPUESTO sin repuestoId ni descripción/precio responde 400, igual que uno con las dos cosas', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const repuesto = await crearRepuesto();
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    const crear = (body: object) => mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, body);

    expect((await crear({ tipo: 'REPUESTO', cantidad: 1 })).status).toBe(400);
    expect(
      (
        await crear({
          tipo: 'REPUESTO',
          repuestoId: repuesto.id,
          descripcion: 'x',
          precioUnitario: '1.00',
          cantidad: 1,
        })
      ).status,
    ).toBe(400);
  });

  it('un repuesto inexistente o desactivado responde 404', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const inactivo = await crearRepuesto({ activo: false });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    const crear = (repuestoId: number) =>
      mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
        tipo: 'REPUESTO',
        repuestoId,
        cantidad: 1,
      });

    expect((await crear(99999)).status).toBe(404);
    expect((await crear(inactivo.id)).status).toBe(404);
  });

  it('edita cantidad y descripción, sin tocar el precio', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const item = await crearItemPresupuesto({
      renglonId: renglon.id,
      cantidad: '1.00',
      precioUnitario: '100.00',
    });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.patch(`/${presupuesto.id}/renglones/${renglon.id}/items/${item.id}`, {
      cantidad: 3,
      descripcion: 'Mano de obra extra',
    });

    expect(res.status).toBe(200);
    const editado = itemPorId(renglonEnRespuesta(res.body, renglon.id), item.id);
    expect(editado).toMatchObject({
      cantidad: '3.00',
      descripcion: 'Mano de obra extra',
      precioUnitario: '100.00',
    });
  });

  it('se elimina', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const item = await crearItemPresupuesto({ renglonId: renglon.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.delete(`/${presupuesto.id}/renglones/${renglon.id}/items/${item.id}`);

    expect(res.status).toBe(200);
    expect(renglonEnRespuesta(res.body, renglon.id).items).toEqual([]);
  });

  it('un ítem ajeno a otro renglón responde 404', async () => {
    const presupuesto = await crearPresupuesto();
    const renglonA = await crearRenglon({ presupuestoId: presupuesto.id });
    const renglonB = await crearRenglon({ presupuestoId: presupuesto.id, orden: 2 });
    const item = await crearItemPresupuesto({ renglonId: renglonA.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.patch(`/${presupuesto.id}/renglones/${renglonB.id}/items/${item.id}`, {
      cantidad: 2,
    });

    expect(res.status).toBe(404);
  });
});

describe('cambiar la tarifa de mano de obra no afecta los ítems ya guardados (PR-4)', () => {
  it('un ítem cargado conserva su precio; uno nuevo toma la tarifa vigente', async () => {
    const { vehiculo } = await crearClienteConVehiculo();
    const ot = await crearOt({ vehiculoId: vehiculo.id, estado: 'EN_REPARACION' });
    const presupuesto = await crearPresupuesto({ otId: ot.id });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    const admin = await sesionDe('configuracion', crearCuentaEmpleado('ADMIN'));

    const creado = await mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
      tipo: 'MANO_OBRA',
      cantidad: 1,
    });
    const itemId = unicoItem(renglonEnRespuesta(creado.body, renglon.id)).id;
    expect(unicoItem(renglonEnRespuesta(creado.body, renglon.id)).precioUnitario).toBe('25000.00');

    const cambio = await admin.patch('', { tarifaHoraManoObra: '40000.00' });
    expect(cambio.status).toBe(200);

    // El ítem ya cargado no cambia aunque se relea el presupuesto.
    const releido = await mecanico.get(`/${presupuesto.id}`);
    const itemReleido = itemPorId(renglonEnRespuesta(releido.body, renglon.id), itemId);
    expect(itemReleido.precioUnitario).toBe('25000.00');

    // Un ítem nuevo, cargado después del cambio, sí toma la tarifa nueva.
    const otroRenglon = await crearRenglon({ presupuestoId: presupuesto.id, orden: 2 });
    const nuevo = await mecanico.post(`/${presupuesto.id}/renglones/${otroRenglon.id}/items`, {
      tipo: 'MANO_OBRA',
      cantidad: 1,
    });
    expect(unicoItem(renglonEnRespuesta(nuevo.body, otroRenglon.id)).precioUnitario).toBe('40000.00');
  });

  it('cambiar el precio de referencia de un repuesto no afecta los ítems ya guardados', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const repuesto = await crearRepuesto({ precioReferencia: '5000.00' });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    const repuestosAdmin = await sesionDe('repuestos', crearCuentaEmpleado('ADMIN'));

    const creado = await mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
      tipo: 'REPUESTO',
      repuestoId: repuesto.id,
      cantidad: 1,
    });
    expect(unicoItem(renglonEnRespuesta(creado.body, renglon.id)).precioUnitario).toBe('5000.00');

    await repuestosAdmin.patch(`/${repuesto.id}`, { precioReferencia: '9000.00' });

    const releido = await mecanico.get(`/${presupuesto.id}`);
    expect(unicoItem(renglonEnRespuesta(releido.body, renglon.id)).precioUnitario).toBe('5000.00');
  });
});

async function presupuestoGuardado(id: number) {
  const [fila] = await db.select().from(presupuestos).where(eq(presupuestos.id, id));
  if (!fila) throw new Error(`No existe el presupuesto ${id}.`);
  return fila;
}

describe('POST /api/v1/presupuestos/:id/emitir (MECANICO, PR-3)', () => {
  it('fija emitidoEn y validoHasta (dias_validez_presupuesto) y pasa a EMITIDO', async () => {
    const AHORA = new Date('2030-01-10T15:00:00Z');
    app = appDeTest({}, () => AHORA);
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/emitir`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('EMITIDO');
    expect(res.body.emitidoEn).toBe(AHORA.toISOString());
    // zona_horaria por defecto es America/Argentina/Buenos_Aires (UTC-3): 2030-01-10T15:00Z es el 10 local.
    expect(res.body.validoHasta).toBe('2030-01-17');
  });

  it('un renglón sin ítems responde 422 RENGLON_SIN_ITEMS', async () => {
    const presupuesto = await crearPresupuesto();
    const sinItems = await crearRenglon({ presupuestoId: presupuesto.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/emitir`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('RENGLON_SIN_ITEMS');
    expect(res.body.details.renglonIds).toEqual([sinItems.id]);
  });

  it('un presupuesto que no está en BORRADOR no se puede emitir', async () => {
    const presupuesto = await crearPresupuesto({ estado: 'ANULADO' });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/emitir`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
  });

  it('un ADMIN o un CLIENTE no pueden emitir: la ruta es de MECANICO', async () => {
    const presupuesto = await crearPresupuesto();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const admin = await sesionDe('presupuestos', crearCuentaEmpleado('ADMIN'));
    const cliente = await sesionDe('presupuestos', crearCuentaCliente());

    expect((await admin.post(`/${presupuesto.id}/emitir`)).status).toBe(403);
    expect((await cliente.post(`/${presupuesto.id}/emitir`)).status).toBe(403);
  });

  it('una vez emitido, cualquier escritura de renglones o ítems responde 409/422 (PR-1, inmutable)', async () => {
    const presupuesto = await crearPresupuesto({
      estado: 'EMITIDO',
      emitidoEn: new Date(),
      validoHasta: '2030-01-17',
    });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const item = await crearItemPresupuesto({ renglonId: renglon.id });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const crearRenglonRes = await mecanico.post(`/${presupuesto.id}/renglones`, {
      descripcion: 'Otro',
      subsistemaId: renglon.subsistemaId,
      criticidad: 'VERDE',
    });
    const editarRenglonRes = await mecanico.patch(`/${presupuesto.id}/renglones/${renglon.id}`, {
      criticidad: 'ROJO',
    });
    const eliminarRenglonRes = await mecanico.delete(`/${presupuesto.id}/renglones/${renglon.id}`);
    const crearItemRes = await mecanico.post(`/${presupuesto.id}/renglones/${renglon.id}/items`, {
      tipo: 'MANO_OBRA',
      cantidad: 1,
    });
    const editarItemRes = await mecanico.patch(
      `/${presupuesto.id}/renglones/${renglon.id}/items/${item.id}`,
      { cantidad: 2 },
    );
    const eliminarItemRes = await mecanico.delete(
      `/${presupuesto.id}/renglones/${renglon.id}/items/${item.id}`,
    );

    for (const res of [
      crearRenglonRes,
      editarRenglonRes,
      eliminarRenglonRes,
      crearItemRes,
      editarItemRes,
      eliminarItemRes,
    ]) {
      expect([409, 422]).toContain(res.status);
    }
    expect((await presupuestoGuardado(presupuesto.id)).estado).toBe('EMITIDO');
  });

  it('un presupuesto inexistente responde 404', async () => {
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    expect((await mecanico.post('/99999/emitir')).status).toBe(404);
  });
});

describe('POST /api/v1/presupuestos/:id/anular (MECANICO, ADMIN)', () => {
  it('anula un BORRADOR', async () => {
    const presupuesto = await crearPresupuesto();
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/anular`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ANULADO');
  });

  it('anula un EMITIDO; también puede hacerlo un ADMIN', async () => {
    const presupuesto = await crearPresupuesto({
      estado: 'EMITIDO',
      emitidoEn: new Date(),
      validoHasta: '2030-01-17',
    });
    const admin = await sesionDe('presupuestos', crearCuentaEmpleado('ADMIN'));

    const res = await admin.post(`/${presupuesto.id}/anular`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ANULADO');
  });

  it('un presupuesto ya respondido no se puede anular', async () => {
    const cliente = await crearCuentaCliente();
    const presupuesto = await crearPresupuesto({
      estado: 'APROBADO',
      emitidoEn: new Date(),
      validoHasta: '2030-01-17',
      respondidoEn: new Date(),
      respondidoPor: cliente.usuario.id,
    });
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));

    const res = await mecanico.post(`/${presupuesto.id}/anular`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
  });

  it('un CLIENTE no puede anular', async () => {
    const presupuesto = await crearPresupuesto();
    const cliente = await sesionDe('presupuestos', crearCuentaCliente());

    expect((await cliente.post(`/${presupuesto.id}/anular`)).status).toBe(403);
  });

  it('un presupuesto inexistente responde 404', async () => {
    const mecanico = await sesionDe('presupuestos', crearCuentaEmpleado('MECANICO'));
    expect((await mecanico.post('/99999/anular')).status).toBe(404);
  });
});
