import { and, eq, lt, sql } from 'drizzle-orm';
import { presupuestos } from '../../db/schema';
import type { FechaLocal } from '../../shared/time';
import type { Db, DbExecutor } from '../../shared/types';

// M5 completa este repositorio con el editor de presupuestos; por ahora sólo tiene lo que necesita el job de vencimiento.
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
}
