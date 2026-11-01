import { eq } from 'drizzle-orm';
import { triajes } from '../../../db/schema';
import type { Db, DbExecutor } from '../../../shared/types';

export type FilaTriaje = typeof triajes.$inferSelect;
export type NuevoTriaje = typeof triajes.$inferInsert;

/** El informe preliminar (docs/04 §10): se persiste recién al concretar la pre-reserva (M7-P6). */
export class TriajesRepository {
  constructor(private readonly db: Db) {}

  async crear(datos: NuevoTriaje, ex: DbExecutor = this.db): Promise<FilaTriaje> {
    const [fila] = await ex.insert(triajes).values(datos).returning();
    if (!fila) throw new Error('Integridad: el INSERT de triajes no devolvió ninguna fila.');
    return fila;
  }

  async buscarPorId(id: number, ex: DbExecutor = this.db): Promise<FilaTriaje | null> {
    const [fila] = await ex.select().from(triajes).where(eq(triajes.id, id));
    return fila ?? null;
  }
}
