import { inArray } from 'drizzle-orm';
import { otItems } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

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
}
