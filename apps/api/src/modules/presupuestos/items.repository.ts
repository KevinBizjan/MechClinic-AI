import { eq, inArray } from 'drizzle-orm';
import { presupuestoItems } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaItemPresupuesto = typeof presupuestoItems.$inferSelect;
export type NuevoItemPresupuesto = typeof presupuestoItems.$inferInsert;

export class ItemsPresupuestoRepository {
  constructor(private readonly db: Db) {}

  async listarDeRenglones(renglonIds: number[], ex: DbExecutor = this.db): Promise<FilaItemPresupuesto[]> {
    if (renglonIds.length === 0) return [];
    return ex.select().from(presupuestoItems).where(inArray(presupuestoItems.renglonId, renglonIds));
  }

  async buscarPorId(id: number, ex: DbExecutor = this.db): Promise<FilaItemPresupuesto | null> {
    const [fila] = await ex.select().from(presupuestoItems).where(eq(presupuestoItems.id, id));
    return fila ?? null;
  }

  async crear(datos: NuevoItemPresupuesto, ex: DbExecutor = this.db): Promise<FilaItemPresupuesto> {
    const [fila] = await ex.insert(presupuestoItems).values(datos).returning();
    if (!fila) throw new Error('El INSERT de presupuesto_items no devolvió la fila.');
    return fila;
  }

  async actualizar(
    id: number,
    cambios: Partial<NuevoItemPresupuesto>,
    ex: DbExecutor = this.db,
  ): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex.update(presupuestoItems).set(cambios).where(eq(presupuestoItems.id, id));
  }

  async eliminar(id: number, ex: DbExecutor = this.db): Promise<boolean> {
    const filas = await ex
      .delete(presupuestoItems)
      .where(eq(presupuestoItems.id, id))
      .returning({ id: presupuestoItems.id });
    return filas.length > 0;
  }
}
