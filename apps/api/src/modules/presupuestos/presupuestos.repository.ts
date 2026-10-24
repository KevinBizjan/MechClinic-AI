import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { presupuestoItems, presupuestoRenglones, presupuestos } from '../../db/schema';
import type { FechaLocal } from '../../shared/time';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaPresupuesto = typeof presupuestos.$inferSelect;

// Presupuestos "en curso" (ux_presupuesto_en_curso): a lo sumo uno por OT.
const EN_CURSO = ['BORRADOR', 'EMITIDO'] as const;

// M5 completa este repositorio con el editor de presupuestos; por ahora sólo tiene lo que necesita el job de
// vencimiento y la proyección de estado visible de la OT (ADR-017).
export class PresupuestosRepository {
  constructor(private readonly db: Db) {}

  /** Pasa a VENCIDO los EMITIDO cuya vigencia terminó antes de `hoy`. Idempotente: devuelve cuántos pasaron. */
  async vencerEmitidosVencidos(hoy: FechaLocal, ex: DbExecutor = this.db): Promise<number> {
    const filas = await ex
      .update(presupuestos)
      .set({ estado: 'VENCIDO', actualizadoEn: sql`now()` })
      .where(and(eq(presupuestos.estado, 'EMITIDO'), lt(presupuestos.validoHasta, hoy)))
      .returning({ id: presupuestos.id });
    return filas.length;
  }

  /** El presupuesto en curso de una OT, si hay uno; a lo sumo uno por `ux_presupuesto_en_curso`. */
  async enCursoDeOt(otId: number, ex: DbExecutor = this.db): Promise<FilaPresupuesto | null> {
    const [fila] = await ex
      .select()
      .from(presupuestos)
      .where(and(eq(presupuestos.otId, otId), inArray(presupuestos.estado, EN_CURSO)));
    return fila ?? null;
  }

  /** Igual que `enCursoDeOt`, para varias OT a la vez (tablero del taller). */
  async enCursoDeOts(otIds: number[], ex: DbExecutor = this.db): Promise<Map<number, FilaPresupuesto>> {
    if (otIds.length === 0) return new Map();
    const filas = await ex
      .select()
      .from(presupuestos)
      .where(and(inArray(presupuestos.otId, otIds), inArray(presupuestos.estado, EN_CURSO)));
    return new Map(filas.map((fila) => [fila.otId, fila]));
  }

  /**
   * Ids de `presupuesto_items` de renglones `APROBADO` de cualquier presupuesto de la OT (OT-4 de
   * docs/requisitos/02): `finalizar` exige que cada uno tenga su `ot_item` cargado.
   */
  async itemsAprobadosDeOt(otId: number, ex: DbExecutor = this.db): Promise<number[]> {
    const filas = await ex
      .select({ id: presupuestoItems.id })
      .from(presupuestoItems)
      .innerJoin(presupuestoRenglones, eq(presupuestoRenglones.id, presupuestoItems.renglonId))
      .innerJoin(presupuestos, eq(presupuestos.id, presupuestoRenglones.presupuestoId))
      .where(and(eq(presupuestos.otId, otId), eq(presupuestoRenglones.decision, 'APROBADO')));
    return filas.map(({ id }) => id);
  }
}
