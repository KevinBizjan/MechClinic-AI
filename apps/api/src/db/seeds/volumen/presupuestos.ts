import type { Tx } from '../../../shared/types';
import { presupuestoItems, presupuestoRenglones, presupuestos } from '../../schema';
import { idsDeRepuestos, idsDeSubsistemas } from '../catalogo';
import type { Generador } from './datos';

export const CANTIDAD_PRESUPUESTOS = 500;

const LOTE_PRESUPUESTOS = Math.floor(65535 / 7); // otId, mecanicoId, estado, emitidoEn, validoHasta, +2
const LOTE_RENGLONES = Math.floor(65535 / 6); // presupuestoId, orden, descripcion, subsistemaId, criticidad, decision
const LOTE_ITEMS = Math.floor(65535 / 6); // renglonId, tipo, repuestoId, descripcion, cantidad, precioUnitario

const DESCRIPCIONES_RENGLON = [
  'Cambio de pastillas y discos de freno',
  'Reemplazo de amortiguadores',
  'Service de aceite y filtros',
  'Cambio de correa de distribución',
  'Reparación del sistema de encendido',
  'Alineación y balanceo',
  'Cambio de batería',
  'Reparación de la suspensión delantera',
] as const;

/**
 * Fase propia (transacción aparte): ~500 presupuestos de muestra (2-4 renglones, 1-3 ítems c/u) sobre OTs ya
 * FINALIZADO/ENTREGADO. Todos quedan EMITIDO (el único estado que, además de BORRADOR/ANULADO, no exige
 * `respondidoEn`/`respondidoPor` — así no hay que simular la aprobación del cliente para que sean válidos).
 */
export async function sembrarPresupuestosVolumen(
  tx: Tx,
  gen: Generador,
  idsOtDisponibles: number[],
  mecanicos: { usuarioId: number; empleadoId: number }[],
): Promise<{ idPresupuesto: number }> {
  const idsSubsistema = [...(await idsDeSubsistemas(tx)).values()];
  const idsRepuesto = [...(await idsDeRepuestos(tx)).values()];

  const cantidad = Math.min(CANTIDAD_PRESUPUESTOS, idsOtDisponibles.length);
  // Sin repetir OT: cada una admite a lo sumo un presupuesto en curso/emitido (`ux_presupuesto_en_curso`).
  // Elegidas al azar con el generador propio (no `Array.sort` con comparador al azar: no es determinístico
  // entre motores de JS).
  const disponibles = [...idsOtDisponibles];
  const otsElegidas: number[] = [];
  for (let i = 0; i < cantidad; i++) {
    const [elegido] = disponibles.splice(gen.entero(0, disponibles.length - 1), 1);
    if (elegido !== undefined) otsElegidas.push(elegido);
  }

  const emitidoEn = Date.now() - 5 * 24 * 60 * 60 * 1000;
  const filasPresupuesto = otsElegidas.map((otId) => ({
    otId,
    mecanicoId: gen.elegir(mecanicos).empleadoId,
    estado: 'EMITIDO' as const,
    emitidoEn: new Date(emitidoEn),
    validoHasta: new Date(emitidoEn + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
  }));

  const idsPresupuesto: number[] = [];
  for (let i = 0; i < filasPresupuesto.length; i += LOTE_PRESUPUESTOS) {
    const devueltas = await tx
      .insert(presupuestos)
      .values(filasPresupuesto.slice(i, i + LOTE_PRESUPUESTOS))
      .returning({ id: presupuestos.id });
    idsPresupuesto.push(...devueltas.map((f) => f.id));
  }

  const filasRenglones: (typeof presupuestoRenglones.$inferInsert)[] = [];
  const renglonesPorPresupuesto: number[] = [];
  for (const presupuestoId of idsPresupuesto) {
    const cantidadRenglones = gen.entero(2, 4);
    renglonesPorPresupuesto.push(cantidadRenglones);
    for (let orden = 1; orden <= cantidadRenglones; orden++) {
      filasRenglones.push({
        presupuestoId,
        orden,
        descripcion: gen.elegir(DESCRIPCIONES_RENGLON),
        subsistemaId: gen.elegir(idsSubsistema),
        criticidad: gen.elegir(['ROJO', 'AMARILLO', 'VERDE'] as const),
      });
    }
  }
  const idsRenglon: number[] = [];
  for (let i = 0; i < filasRenglones.length; i += LOTE_RENGLONES) {
    const devueltas = await tx
      .insert(presupuestoRenglones)
      .values(filasRenglones.slice(i, i + LOTE_RENGLONES))
      .returning({ id: presupuestoRenglones.id });
    idsRenglon.push(...devueltas.map((f) => f.id));
  }

  const filasItems = idsRenglon.flatMap((renglonId) =>
    Array.from({ length: gen.entero(1, 3) }, () => {
      const esManoObra = gen.booleano(0.4);
      return {
        renglonId,
        tipo: esManoObra ? ('MANO_OBRA' as const) : ('REPUESTO' as const),
        repuestoId: esManoObra ? null : gen.elegir(idsRepuesto),
        descripcion: esManoObra ? 'Mano de obra' : 'Repuesto',
        cantidad: esManoObra ? String(gen.elegir([0.5, 1, 1.5, 2, 3])) : String(gen.entero(1, 4)),
        precioUnitario: String(gen.entero(2000, 250_000)),
      };
    }),
  );
  for (let i = 0; i < filasItems.length; i += LOTE_ITEMS) {
    await tx.insert(presupuestoItems).values(filasItems.slice(i, i + LOTE_ITEMS));
  }

  const idPresupuesto = idsPresupuesto[0];
  if (idPresupuesto === undefined) throw new Error('El seed de volumen no generó ningún presupuesto.');
  return { idPresupuesto };
}
