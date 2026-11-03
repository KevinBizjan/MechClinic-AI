import { asc, count, eq, inArray } from 'drizzle-orm';
import { otItemAdjuntos } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaAdjunto = typeof otItemAdjuntos.$inferSelect;
export type NuevoAdjunto = typeof otItemAdjuntos.$inferInsert;

/** Fotos de un ítem de OT (`ot_item_adjuntos`): sólo la referencia, el archivo vive en el bucket (ADR-019). */
export class OtAdjuntosRepository {
  constructor(private readonly db: Db) {}

  async crear(datos: NuevoAdjunto, ex: DbExecutor = this.db): Promise<FilaAdjunto> {
    const [fila] = await ex.insert(otItemAdjuntos).values(datos).returning();
    if (!fila) throw new Error('El INSERT de ot_item_adjuntos no devolvió la fila.');
    return fila;
  }

  async contarDeItem(otItemId: number, ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex
      .select({ total: count() })
      .from(otItemAdjuntos)
      .where(eq(otItemAdjuntos.otItemId, otItemId));
    return fila?.total ?? 0;
  }

  /** Cuántas fotos tiene cada ítem; los que no tienen ninguna no aparecen en el mapa. */
  async contarPorItems(otItemIds: number[], ex: DbExecutor = this.db): Promise<Map<number, number>> {
    if (otItemIds.length === 0) return new Map();
    const filas = await ex
      .select({ otItemId: otItemAdjuntos.otItemId, total: count() })
      .from(otItemAdjuntos)
      .where(inArray(otItemAdjuntos.otItemId, otItemIds))
      .groupBy(otItemAdjuntos.otItemId);
    return new Map(filas.map(({ otItemId, total }) => [otItemId, total]));
  }

  /** En el orden en que se subieron. */
  async listarDeItems(otItemIds: number[], ex: DbExecutor = this.db): Promise<FilaAdjunto[]> {
    if (otItemIds.length === 0) return [];
    return ex
      .select()
      .from(otItemAdjuntos)
      .where(inArray(otItemAdjuntos.otItemId, otItemIds))
      .orderBy(asc(otItemAdjuntos.creadoEn), asc(otItemAdjuntos.id));
  }
}
