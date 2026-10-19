import { eq, sql } from 'drizzle-orm';
import { configuracionTaller } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaConfiguracion = typeof configuracionTaller.$inferSelect;
export type CambiosConfiguracion = Partial<typeof configuracionTaller.$inferInsert>;

// Fila única: el CHECK (id = 1) de la tabla la garantiza (docs/03 I12).
const ID_UNICO = 1;

export class ConfiguracionRepository {
  constructor(private readonly db: Db) {}

  async obtener(ex: DbExecutor = this.db): Promise<FilaConfiguracion | null> {
    const [fila] = await ex.select().from(configuracionTaller).where(eq(configuracionTaller.id, ID_UNICO));
    return fila ?? null;
  }

  async actualizar(
    cambios: CambiosConfiguracion,
    ex: DbExecutor = this.db,
  ): Promise<FilaConfiguracion | null> {
    const [fila] = await ex
      .update(configuracionTaller)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(configuracionTaller.id, ID_UNICO))
      .returning();
    return fila ?? null;
  }
}
