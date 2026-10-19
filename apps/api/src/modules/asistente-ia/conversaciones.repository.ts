import { and, inArray, lt, sql } from 'drizzle-orm';
import { conversacionesIa } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

// M7 completa este repositorio con el alta de conversaciones y mensajes; por ahora sólo tiene lo que necesita el
// job de abandono.
export class ConversacionesRepository {
  constructor(private readonly db: Db) {}

  /**
   * Pasa a ABANDONADA las conversaciones abiertas (ACTIVA o con el triaje completo) sin actividad desde antes de
   * `limite`. La actividad es `actualizado_en`: M7 tiene que tocarlo con cada mensaje. Idempotente.
   */
  async abandonarInactivas(limite: Date, ex: DbExecutor = this.db): Promise<number> {
    const filas = await ex
      .update(conversacionesIa)
      .set({ estado: 'ABANDONADA', actualizadoEn: sql`now()` })
      .where(
        and(
          inArray(conversacionesIa.estado, ['ACTIVA', 'TRIAJE_COMPLETO']),
          lt(conversacionesIa.actualizadoEn, limite),
        ),
      )
      .returning({ id: conversacionesIa.id });
    return filas.length;
  }
}
