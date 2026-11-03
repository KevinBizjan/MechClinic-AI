import { asc, inArray } from 'drizzle-orm';
import { otNotasCorreccion } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaNotaCorreccion = typeof otNotasCorreccion.$inferSelect;
export type NuevaNotaCorreccion = typeof otNotasCorreccion.$inferInsert;

/** Correcciones posteriores a la entrega (H-3): sólo se agregan, nunca se editan ni se borran. */
export class OtNotasCorreccionRepository {
  constructor(private readonly db: Db) {}

  async crear(datos: NuevaNotaCorreccion, ex: DbExecutor = this.db): Promise<FilaNotaCorreccion> {
    const [fila] = await ex.insert(otNotasCorreccion).values(datos).returning();
    if (!fila) throw new Error('El INSERT de ot_notas_correccion no devolvió la fila.');
    return fila;
  }

  /** De la más vieja a la más nueva, para leerlas en orden junto al original. */
  async listarDeItems(otItemIds: number[], ex: DbExecutor = this.db): Promise<FilaNotaCorreccion[]> {
    if (otItemIds.length === 0) return [];
    return ex
      .select()
      .from(otNotasCorreccion)
      .where(inArray(otNotasCorreccion.otItemId, otItemIds))
      .orderBy(asc(otNotasCorreccion.creadoEn), asc(otNotasCorreccion.id));
  }
}
