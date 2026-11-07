import { eq } from 'drizzle-orm';
import { hashClave } from '../../../shared/claves';
import type { Tx } from '../../../shared/types';
import {
  configuracionTaller,
  empleados,
  ordenesTrabajo,
  otInspeccionesIngreso,
  otItems,
  usuarios,
} from '../../schema';
import { idsDeRepuestos, idsDeSubsistemas } from '../catalogo';
import { APELLIDOS, type Generador, NOMBRES } from './datos';

export const CANTIDAD_OTS = 10_000;
export const CANTIDAD_MECANICOS = 10;
const UN_DIA_MS = 24 * 60 * 60 * 1000;

const LOTE_OTS = Math.floor(65535 / 12);
const LOTE_INSPECCIONES = Math.floor(65535 / 6);
const LOTE_ITEMS = Math.floor(65535 / 8);

const MOTIVOS = [
  'Ruido al frenar',
  'Pérdida de potencia',
  'Service programado',
  'Testigo de check engine encendido',
  'Vibración en el volante',
  'Pérdida de aceite',
  'No arranca',
  'Recalentamiento del motor',
  'Ruido en la suspensión',
  'Falla eléctrica intermitente',
] as const;

export interface OrdenesTrabajoVolumen {
  /** Primera OT generada: siempre tiene ítems, sirve de fixture para `GET /ordenes-trabajo/:id/items`. */
  idOtConItems: number;
  /** Candidatas a tener un presupuesto de muestra (FINALIZADO o ENTREGADO). */
  idsOtParaPresupuesto: number[];
  mecanicos: { usuarioId: number; empleadoId: number }[];
}

/**
 * Fase propia (transacción aparte): mecánicos + 10.000 OTs con ítems e inspección de ingreso. Por vehículo, en
 * orden cronológico; sólo la última OT de cada vehículo puede quedar "abierta" (PENDIENTE/EN_REPARACION/
 * ESPERA_REPUESTOS/FINALIZADO) — así `ux_ot_vehiculo_abierta` nunca se viola, sin reintentos.
 */
export async function sembrarOrdenesTrabajo(
  tx: Tx,
  gen: Generador,
  clave: string,
  idsVehiculo: number[],
  titularDe: Map<number, number>,
): Promise<OrdenesTrabajoVolumen> {
  const [admin] = await tx
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.rol, 'ADMIN'))
    .orderBy(usuarios.id)
    .limit(1);
  if (!admin) throw new Error('El seed de volumen necesita un administrador (¿corrió el seed base?).');
  const [config] = await tx
    .select({ tarifa: configuracionTaller.tarifaHoraManoObra })
    .from(configuracionTaller);
  if (!config) throw new Error('El seed de volumen necesita la configuración del taller.');
  const idsSubsistema = [...(await idsDeSubsistemas(tx)).values()];
  const idsRepuesto = [...(await idsDeRepuestos(tx)).values()];

  const hash = await hashClave(clave);
  const mecanicos: { usuarioId: number; empleadoId: number }[] = [];
  for (let i = 0; i < CANTIDAD_MECANICOS; i++) {
    const [usuario] = await tx
      .insert(usuarios)
      .values({ email: `mecanico.volumen${i}@taller.local`, passwordHash: hash, rol: 'MECANICO' })
      .returning({ id: usuarios.id });
    if (!usuario) throw new Error('El seed de volumen no pudo crear un mecánico.');
    const [empleado] = await tx
      .insert(empleados)
      .values({ usuarioId: usuario.id, nombre: gen.elegir(NOMBRES), apellido: gen.elegir(APELLIDOS) })
      .returning({ id: empleados.id });
    if (!empleado) throw new Error('El seed de volumen no pudo crear el perfil del mecánico.');
    mecanicos.push({ usuarioId: usuario.id, empleadoId: empleado.id });
  }

  // 3 OTs por vehículo + 1 extra para los primeros 1.000 vehículos: 3.000*3 + 1.000 = 10.000.
  const ahora = Date.now();
  const filasOt: (typeof ordenesTrabajo.$inferInsert)[] = [];
  const itemsPorOt: { subsistema: number; repuesto: number | null; manoObra: boolean; cantidad: string }[][] =
    [];
  const inspeccionPorOt: boolean[] = [];

  idsVehiculo.forEach((vehiculoId, indiceVehiculo) => {
    const clienteId = titularDe.get(vehiculoId);
    if (clienteId === undefined)
      throw new Error(`El seed de volumen no tiene titular para el vehículo ${vehiculoId}.`);
    const cantidadOts = 3 + (indiceVehiculo < 1000 ? 1 : 0);
    let cursor = ahora - gen.entero(180, 1800) * UN_DIA_MS;
    let km = gen.entero(5000, 20_000);

    for (let j = 0; j < cantidadOts; j++) {
      const esUltima = j === cantidadOts - 1;
      km += gen.entero(500, 3000);
      let ingresadoEn = cursor;
      cursor += gen.entero(20, 200) * UN_DIA_MS;
      if (ingresadoEn > ahora) ingresadoEn = ahora - gen.entero(0, 10) * UN_DIA_MS;

      const quedaAbierta = esUltima && gen.booleano(0.25);
      let estado: (typeof ordenesTrabajo.$inferInsert)['estado'];
      let finalizadoEn: number | null = null;
      let entregadoEn: number | null = null;
      if (quedaAbierta) {
        estado = gen.elegir(['PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO'] as const);
        if (estado === 'FINALIZADO') finalizadoEn = ingresadoEn + gen.entero(1, 3) * UN_DIA_MS;
      } else if (gen.booleano(0.9)) {
        estado = 'ENTREGADO';
        finalizadoEn = ingresadoEn + gen.entero(1, 5) * UN_DIA_MS;
        entregadoEn = finalizadoEn + gen.entero(0, 2) * UN_DIA_MS;
      } else {
        estado = 'CANCELADA';
      }

      const mecanico = gen.elegir(mecanicos);
      filasOt.push({
        vehiculoId,
        clienteId,
        mecanicoId: mecanico.empleadoId,
        estado,
        kmIngreso: km,
        motivoIngreso: gen.elegir(MOTIVOS),
        ingresadoEn: new Date(ingresadoEn),
        finalizadoEn: finalizadoEn === null ? null : new Date(finalizadoEn),
        entregadoEn: entregadoEn === null ? null : new Date(entregadoEn),
        creadoPor: admin.id,
      });

      const cantidadItems = gen.entero(1, 5);
      itemsPorOt.push(
        Array.from({ length: cantidadItems }, () => {
          const esManoObra = gen.booleano(0.4);
          return {
            subsistema: gen.elegir(idsSubsistema),
            repuesto: esManoObra ? null : gen.elegir(idsRepuesto),
            manoObra: esManoObra,
            cantidad: esManoObra ? String(gen.elegir([0.5, 1, 1.5, 2, 3, 4])) : String(gen.entero(1, 4)),
          };
        }),
      );
      inspeccionPorOt.push(true);
    }
  });

  const idsOt: number[] = [];
  for (let i = 0; i < filasOt.length; i += LOTE_OTS) {
    const devueltas = await tx
      .insert(ordenesTrabajo)
      .values(filasOt.slice(i, i + LOTE_OTS))
      .returning({ id: ordenesTrabajo.id });
    idsOt.push(...devueltas.map((f) => f.id));
  }

  const filasInspecciones = idsOt.map((otId, i) => {
    const mecanico = gen.elegir(mecanicos);
    return inspeccionPorOt[i]
      ? {
          otId,
          temperaturaRefrigeranteC: gen.entero(80, 105),
          presionAceiteBar: String(gen.entero(20, 45) / 10),
          voltajeBateriaV: String(gen.entero(115, 135) / 10),
          registradoPor: mecanico.usuarioId,
        }
      : null;
  });
  const filasInspeccionesValidas = filasInspecciones.filter((f) => f !== null);
  for (let i = 0; i < filasInspeccionesValidas.length; i += LOTE_INSPECCIONES) {
    await tx.insert(otInspeccionesIngreso).values(filasInspeccionesValidas.slice(i, i + LOTE_INSPECCIONES));
  }

  const filasItems = idsOt.flatMap((otId, i) => {
    const mecanico = gen.elegir(mecanicos);
    return (itemsPorOt[i] ?? []).map((item) => ({
      otId,
      subsistemaId: item.subsistema,
      tipo: item.manoObra ? ('MANO_OBRA' as const) : ('REPUESTO' as const),
      repuestoId: item.repuesto,
      descripcion: item.manoObra ? 'Mano de obra' : 'Repuesto',
      cantidad: item.cantidad,
      precioUnitario: item.manoObra ? config.tarifa : String(gen.entero(2000, 250_000)),
      registradoPor: mecanico.usuarioId,
    }));
  });
  for (let i = 0; i < filasItems.length; i += LOTE_ITEMS) {
    await tx.insert(otItems).values(filasItems.slice(i, i + LOTE_ITEMS));
  }

  const idOtConItems = idsOt[0];
  if (idOtConItems === undefined) throw new Error('El seed de volumen no generó ninguna OT.');
  const idsOtParaPresupuesto = idsOt.filter(
    (_, i) => filasOt[i]?.estado === 'FINALIZADO' || filasOt[i]?.estado === 'ENTREGADO',
  );

  return { idOtConItems, idsOtParaPresupuesto, mecanicos };
}
