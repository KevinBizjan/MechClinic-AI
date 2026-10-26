import { asc, eq, max } from 'drizzle-orm';
import { presupuestoRenglones } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaRenglon = typeof presupuestoRenglones.$inferSelect;
export type NuevoRenglon = typeof presupuestoRenglones.$inferInsert;

export class RenglonesRepository {
  constructor(private readonly db: Db) {}

  async listarDePresupuesto(presupuestoId: number, ex: DbExecutor = this.db): Promise<FilaRenglon[]> {
    return ex
      .select()
      .from(presupuestoRenglones)
      .where(eq(presupuestoRenglones.presupuestoId, presupuestoId))
      .orderBy(asc(presupuestoRenglones.orden));
  }

  async buscarPorId(id: number, ex: DbExecutor = this.db): Promise<FilaRenglon | null> {
    const [fila] = await ex.select().from(presupuestoRenglones).where(eq(presupuestoRenglones.id, id));
    return fila ?? null;
  }

  /** Un lugar después del último del presupuesto: un renglón nuevo sin `orden` va al final. */
  async siguienteOrden(presupuestoId: number, ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex
      .select({ maximo: max(presupuestoRenglones.orden) })
      .from(presupuestoRenglones)
      .where(eq(presupuestoRenglones.presupuestoId, presupuestoId));
    return (fila?.maximo ?? 0) + 1;
  }

  async crear(datos: NuevoRenglon, ex: DbExecutor = this.db): Promise<FilaRenglon> {
    const [fila] = await ex.insert(presupuestoRenglones).values(datos).returning();
    if (!fila) throw new Error('El INSERT de presupuesto_renglones no devolvió la fila.');
    return fila;
  }

  async actualizar(id: number, cambios: Partial<NuevoRenglon>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex.update(presupuestoRenglones).set(cambios).where(eq(presupuestoRenglones.id, id));
  }

  /** `true` si existía. Sus ítems se borran con él (`ON DELETE CASCADE`, docs/03 §1). */
  async eliminar(id: number, ex: DbExecutor = this.db): Promise<boolean> {
    const filas = await ex
      .delete(presupuestoRenglones)
      .where(eq(presupuestoRenglones.id, id))
      .returning({ id: presupuestoRenglones.id });
    return filas.length > 0;
  }
}
