import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import {
  crearCliente,
  crearConfiguracion,
  crearConversacion,
  crearEmpleado,
  crearInspeccion,
  crearItemPresupuesto,
  crearOt,
  crearOtItem,
  crearPresupuesto,
  crearPuesto,
  crearRenglon,
  crearRepuesto,
  crearSubsistema,
  crearTurno,
  crearUsuario,
  crearVehiculo,
  hora,
} from './factories';

// Las 13 tablas con `actualizado_en` (docs/03 §1): cada una debe tener su trigger.
const TABLAS_CON_TRIGGER = [
  ['usuarios', crearUsuario],
  ['empleados', crearEmpleado],
  ['clientes', crearCliente],
  ['vehiculos', crearVehiculo],
  ['configuracion_taller', crearConfiguracion],
  ['repuestos', crearRepuesto],
  ['puestos_trabajo', crearPuesto],
  ['conversaciones_ia', crearConversacion],
  ['turnos', crearTurno],
  ['ordenes_trabajo', crearOt],
  ['ot_inspecciones_ingreso', crearInspeccion],
  ['presupuestos', crearPresupuesto],
  ['ot_items', crearOtItem],
] as const;

describe('trigger set_actualizado_en', () => {
  it.each(TABLAS_CON_TRIGGER)('%s renueva actualizado_en en cada UPDATE', async (tabla, crear) => {
    const fila = await crear();

    // El valor asignado a mano (año 2000) debe ser reemplazado por now() del trigger. Se compara en SQL:
    // db.execute devuelve los timestamps como texto.
    const desde = fila.actualizadoEn.toISOString();
    const { rows } = await db.execute<{ renovado: boolean }>(
      sql.raw(
        `UPDATE "${tabla}" SET actualizado_en = '2000-01-01' WHERE id = ${fila.id}
         RETURNING actualizado_en > '${desde}'::timestamptz AS renovado`,
      ),
    );

    expect(rows).toEqual([{ renovado: true }]);
  });
});

describe('vista v_presupuesto_totales', () => {
  const totalesDe = async (presupuestoId: number) =>
    (
      await db.execute(sql`
        SELECT total_general::numeric(14,2)::text AS general, total_rojo::numeric(14,2)::text AS rojo,
               total_amarillo::numeric(14,2)::text AS amarillo, total_verde::numeric(14,2)::text AS verde,
               total_repuestos::numeric(14,2)::text AS repuestos, total_mano_obra::numeric(14,2)::text AS mano_obra,
               total_aprobado::numeric(14,2)::text AS aprobado
        FROM v_presupuesto_totales WHERE presupuesto_id = ${presupuestoId}`)
    ).rows;

  it('suma los ítems por criticidad, por tipo y por decisión del cliente', async () => {
    const presupuesto = await crearPresupuesto();
    const rojo = await crearRenglon({
      presupuestoId: presupuesto.id,
      criticidad: 'ROJO',
      decision: 'APROBADO',
    });
    const verde = await crearRenglon({
      presupuestoId: presupuesto.id,
      criticidad: 'VERDE',
      decision: 'RECHAZADO',
    });
    const repuesto = await crearRepuesto();
    await crearItemPresupuesto({
      renglonId: rojo.id,
      tipo: 'REPUESTO',
      repuestoId: repuesto.id,
      cantidad: '2.00',
      precioUnitario: '500.50',
    });
    await crearItemPresupuesto({ renglonId: rojo.id, cantidad: '1.50', precioUnitario: '100.10' });
    await crearItemPresupuesto({ renglonId: verde.id, cantidad: '1.00', precioUnitario: '50.00' });

    expect(await totalesDe(presupuesto.id)).toEqual([
      {
        general: '1201.15',
        rojo: '1151.15',
        amarillo: '0.00',
        verde: '50.00',
        repuestos: '1001.00',
        mano_obra: '200.15',
        aprobado: '1151.15',
      },
    ]);
  });

  it('devuelve ceros para un renglón sin ítems', async () => {
    const renglon = await crearRenglon();

    expect(await totalesDe(renglon.presupuestoId)).toEqual([
      {
        general: '0.00',
        rojo: '0.00',
        amarillo: '0.00',
        verde: '0.00',
        repuestos: '0.00',
        mano_obra: '0.00',
        aprobado: '0.00',
      },
    ]);
  });
});

describe('vista v_historial_clinico', () => {
  it('lista solo los trabajos de OT entregadas, con el vencimiento de la garantía', async () => {
    const vehiculo = await crearVehiculo();
    const subsistema = await crearSubsistema({ codigo: 'FRENOS' });
    const entregada = await crearOt({
      vehiculoId: vehiculo.id,
      estado: 'ENTREGADO',
      kmIngreso: 50_000,
      ingresadoEn: hora(-72),
      finalizadoEn: hora(-48),
      entregadoEn: hora(0),
    });
    await crearOtItem({
      otId: entregada.id,
      subsistemaId: subsistema.id,
      descripcion: 'Pastillas',
      garantiaMeses: 12,
      garantiaKm: 10_000,
    });
    await crearOtItem({ otId: entregada.id, subsistemaId: subsistema.id, descripcion: 'Sin garantía' });
    const abierta = await crearOt({ vehiculoId: vehiculo.id });
    await crearOtItem({ otId: abierta.id });

    const { rows } = await db.execute(sql`
      SELECT ot_id::int AS ot_id, subsistema, descripcion, garantia_vence_el::text AS vence_el,
             garantia_vence_km AS vence_km
      FROM v_historial_clinico WHERE vehiculo_id = ${vehiculo.id} ORDER BY descripcion`);

    expect(rows).toEqual([
      {
        ot_id: entregada.id,
        subsistema: 'FRENOS',
        descripcion: 'Pastillas',
        vence_el: '2031-01-07',
        vence_km: 60_000,
      },
      {
        ot_id: entregada.id,
        subsistema: 'FRENOS',
        descripcion: 'Sin garantía',
        vence_el: null,
        vence_km: null,
      },
    ]);
  });
});
