import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { ordenesTrabajo, otItems, presupuestoRenglones, presupuestos } from '../../src/db/schema';
import { crearClienteConVehiculo } from '../agenda/escenario';
import { appDeTest, entornoDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearConfiguracion,
  crearItemPresupuesto,
  crearOt,
  crearOtItem,
  crearPresupuesto,
  crearRenglon,
} from '../factories';

let app: Express;

type Sesion = ReturnType<typeof conSesion>;
const sesionDe = async (email: string): Promise<Sesion> =>
  conSesion(app, await tokenDe(app, email), 'presupuestos');

beforeEach(async () => {
  app = appDeTest();
  await crearConfiguracion();
});

async function otGuardada(id: number) {
  const [fila] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id));
  if (!fila) throw new Error(`No existe la OT ${id}.`);
  return fila;
}

async function presupuestoGuardado(id: number) {
  const [fila] = await db.select().from(presupuestos).where(eq(presupuestos.id, id));
  if (!fila) throw new Error(`No existe el presupuesto ${id}.`);
  return fila;
}

async function renglonGuardado(id: number) {
  const [fila] = await db.select().from(presupuestoRenglones).where(eq(presupuestoRenglones.id, id));
  if (!fila) throw new Error(`No existe el renglón ${id}.`);
  return fila;
}

async function otItemsDe(otId: number) {
  return db.select().from(otItems).where(eq(otItems.otId, otId));
}

/** Escenario base: una OT PENDIENTE de un cliente con vehículo propio, con un presupuesto EMITIDO. */
async function escenario(datosOt: { estado?: 'PENDIENTE' | 'EN_REPARACION' } = {}) {
  const cuenta = await crearClienteConVehiculo();
  const ot = await crearOt({
    vehiculoId: cuenta.vehiculo.id,
    clienteId: cuenta.cliente.id,
    estado: datosOt.estado ?? 'PENDIENTE',
  });
  const presupuesto = await crearPresupuesto({
    otId: ot.id,
    estado: 'EMITIDO',
    emitidoEn: new Date(),
    validoHasta: '2030-01-17',
  });
  return { cuenta, ot, presupuesto };
}

describe('POST /api/v1/presupuestos/:id/respuesta: permisos y validación', () => {
  it('un CLIENTE ajeno recibe 404, igual que uno inexistente (CLAUDE.md §6)', async () => {
    const { presupuesto } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const ajeno = await sesionDe((await crearCuentaCliente()).usuario.email);

    const res = await ajeno.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(404);
  });

  it('un ADMIN sin nota responde 400: la respuesta telefónica exige una nota', async () => {
    const { presupuesto } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const admin = await sesionDe((await crearCuentaEmpleado('ADMIN')).usuario.email);

    const res = await admin.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(400);
  });

  it('un ADMIN con nota puede responder por el cliente (teléfono)', async () => {
    const { presupuesto, cuenta } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const admin = await sesionDe((await crearCuentaEmpleado('ADMIN')).usuario.email);

    const res = await admin.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
      nota: 'El cliente llamó y aprobó todo.',
    });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('APROBADO');
    // respondidoPor siempre es quien respondió, no el titular de la OT (docs/03 §8).
    expect(res.body.respondidoPor).not.toBe(cuenta.usuario.id);
  });

  it('un MECANICO no puede responder: la ruta es de CLIENTE o ADMIN', async () => {
    const { presupuesto } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const mecanico = await sesionDe((await crearCuentaEmpleado('MECANICO')).usuario.email);

    const res = await mecanico.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(403);
  });

  it('falta la decisión de un renglón pendiente: 400 DECISION_INCOMPLETA', async () => {
    const { presupuesto, cuenta } = await escenario();
    const unoA = await crearRenglon({ presupuestoId: presupuesto.id });
    const unoB = await crearRenglon({ presupuestoId: presupuesto.id, orden: 2 });
    await crearItemPresupuesto({ renglonId: unoA.id });
    await crearItemPresupuesto({ renglonId: unoB.id });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: unoA.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('DECISION_INCOMPLETA');
  });

  it('un presupuesto que no está EMITIDO no admite respuesta (422)', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({ vehiculoId: cuenta.vehiculo.id, clienteId: cuenta.cliente.id });
    const presupuesto = await crearPresupuesto({ otId: ot.id });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
  });
});

describe('POST /api/v1/presupuestos/:id/respuesta: efectos en la OT (OT-2, OT-6)', () => {
  it('aprobar todo pasa la OT PENDIENTE a EN_REPARACION y copia los ítems a ot_items', async () => {
    const { ot, presupuesto, cuenta } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id, criticidad: 'ROJO' });
    const item = await crearItemPresupuesto({
      renglonId: renglon.id,
      cantidad: '2.00',
      precioUnitario: '500.00',
    });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('APROBADO');
    expect((await otGuardada(ot.id)).estado).toBe('EN_REPARACION');
    const copiados = await otItemsDe(ot.id);
    expect(copiados).toHaveLength(1);
    expect(copiados[0]).toMatchObject({
      presupuestoItemId: item.id,
      subsistemaId: renglon.subsistemaId,
      descripcion: item.descripcion,
      cantidad: '2.00',
      precioUnitario: '500.00',
    });
  });

  it('rechazar todo, sin otro presupuesto en curso, cancela la OT PENDIENTE (OT-6)', async () => {
    const { ot, presupuesto, cuenta } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'RECHAZADO' }],
    });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('RECHAZADO');
    expect((await otGuardada(ot.id)).estado).toBe('CANCELADA');
    expect(await otItemsDe(ot.id)).toHaveLength(0);
  });

  it('una respuesta mixta deriva APROBADO_PARCIAL y sólo copia los ítems de los renglones aprobados', async () => {
    const { ot, presupuesto, cuenta } = await escenario();
    const aprobado = await crearRenglon({ presupuestoId: presupuesto.id, criticidad: 'ROJO' });
    const rechazado = await crearRenglon({ presupuestoId: presupuesto.id, criticidad: 'VERDE', orden: 2 });
    const itemAprobado = await crearItemPresupuesto({ renglonId: aprobado.id });
    await crearItemPresupuesto({ renglonId: rechazado.id });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [
        { renglonId: aprobado.id, decision: 'APROBADO' },
        { renglonId: rechazado.id, decision: 'RECHAZADO' },
      ],
    });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('APROBADO_PARCIAL');
    expect((await otGuardada(ot.id)).estado).toBe('EN_REPARACION');
    const copiados = await otItemsDe(ot.id);
    expect(copiados).toHaveLength(1);
    expect(copiados[0]?.presupuestoItemId).toBe(itemAprobado.id);
  });

  it('un presupuesto adicional aprobado mientras la OT ya está EN_REPARACION suma ítems nuevos sin alterar su estado', async () => {
    const { ot, presupuesto: primero, cuenta } = await escenario({ estado: 'EN_REPARACION' });
    // El primer presupuesto de la OT ya se respondió (es como quedó la OT en EN_REPARACION); éste es el nuevo.
    await db
      .update(presupuestos)
      .set({ estado: 'APROBADO', respondidoEn: new Date(), respondidoPor: cuenta.usuario.id })
      .where(eq(presupuestos.id, primero.id));
    const adicional = await crearPresupuesto({
      otId: ot.id,
      estado: 'EMITIDO',
      emitidoEn: new Date(),
      validoHasta: '2030-01-17',
    });
    const renglon = await crearRenglon({ presupuestoId: adicional.id });
    const item = await crearItemPresupuesto({ renglonId: renglon.id });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${adicional.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(200);
    expect((await otGuardada(ot.id)).estado).toBe('EN_REPARACION');
    const copiados = await otItemsDe(ot.id);
    expect(copiados.map((i) => i.presupuestoItemId)).toEqual([item.id]);
  });

  it('dispara presupuesto.respondido y, si cambia la OT, ot.estado_cambiado', async () => {
    const entorno = entornoDeTest();
    app = entorno.app;
    const { ot, presupuesto, cuenta } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id });
    const cliente = await sesionDe(cuenta.usuario.email);

    const tipos: string[] = [];
    entorno.contenedor.eventos.suscribir('presupuesto.respondido', (e) => {
      tipos.push(e.tipo);
      expect(e.presupuestoId).toBe(presupuesto.id);
    });
    entorno.contenedor.eventos.suscribir('ot.estado_cambiado', (e) => {
      tipos.push(e.tipo);
      expect(e.otId).toBe(ot.id);
    });

    await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });
    await entorno.contenedor.eventos.vaciar();

    expect(tipos).toEqual(['presupuesto.respondido', 'ot.estado_cambiado']);
  });
});

describe('POST /api/v1/presupuestos/:id/respuesta: rollback si falla la copia a ot_items', () => {
  it('un presupuesto_item_id duplicado en ot_items revierte toda la respuesta', async () => {
    const { ot, presupuesto, cuenta } = await escenario();
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    const item = await crearItemPresupuesto({ renglonId: renglon.id });
    // Simula que ese ítem ya se había copiado por otro camino: la copia de la respuesta va a chocar con el
    // UNIQUE de `ot_items.presupuesto_item_id` y Postgres revierte toda la transacción (ADR-007).
    await crearOtItem({ otId: ot.id, presupuestoItemId: item.id, subsistemaId: renglon.subsistemaId });
    const cliente = await sesionDe(cuenta.usuario.email);

    const res = await cliente.post(`/${presupuesto.id}/respuesta`, {
      decisiones: [{ renglonId: renglon.id, decision: 'APROBADO' }],
    });

    expect(res.status).toBe(409);
    // Nada de lo que hubiera hecho la respuesta quedó: ni la decisión, ni el estado del presupuesto ni el de la OT.
    expect((await renglonGuardado(renglon.id)).decision).toBe('PENDIENTE');
    expect((await presupuestoGuardado(presupuesto.id)).estado).toBe('EMITIDO');
    expect((await otGuardada(ot.id)).estado).toBe('PENDIENTE');
    expect(await otItemsDe(ot.id)).toHaveLength(1);
  });
});
