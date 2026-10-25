import { inArray } from 'drizzle-orm';
import { otItems } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaOtItem = typeof otItems.$inferSelect;
export type NuevoOtItem = typeof otItems.$inferInsert;

export class OtItemsRepository {
  constructor(private readonly db: Db) {}

  /**
   * De los ids de `presupuesto_items` dados, cuáles ya tienen su `ot_item` cargado (trazabilidad cotizado →
   * ejecutado, OT-4 de docs/requisitos/02).
   */
  async presupuestoItemIdsEjecutados(ids: number[], ex: DbExecutor = this.db): Promise<Set<number>> {
    if (ids.length === 0) return new Set();
    const filas = await ex
      .select({ presupuestoItemId: otItems.presupuestoItemId })
      .from(otItems)
      .where(inArray(otItems.presupuestoItemId, ids));
    return new Set(
      filas.flatMap(({ presupuestoItemId }) => (presupuestoItemId === null ? [] : [presupuestoItemId])),
    );
  }

  /** Copia un ítem aprobado a `ot_items` (OT-2): `presupuestoItemId` es único, así que copiarlo dos veces es 409. */
  async crear(datos: NuevoOtItem, ex: DbExecutor = this.db): Promise<FilaOtItem> {
    const [fila] = await ex.insert(otItems).values(datos).returning();
    if (!fila) throw new Error('El INSERT de ot_items no devolvió la fila.');
    return fila;
  }
}
