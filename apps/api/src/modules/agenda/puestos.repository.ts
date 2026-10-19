import type { ListarPuestosQuery } from '@taller/shared';
import { asc, eq, max, sql } from 'drizzle-orm';
import { puestosTrabajo } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaPuesto = typeof puestosTrabajo.$inferSelect;
export type NuevoPuesto = typeof puestosTrabajo.$inferInsert;

export class PuestosRepository {
  constructor(private readonly db: Db) {}

  /** En el orden de asignación y de visualización (`orden`, luego `id`). */
  async listar({ activo }: ListarPuestosQuery, ex: DbExecutor = this.db): Promise<FilaPuesto[]> {
    return ex
      .select()
      .from(puestosTrabajo)
      .where(activo === undefined ? undefined : eq(puestosTrabajo.activo, activo))
      .orderBy(asc(puestosTrabajo.orden), asc(puestosTrabajo.id));
  }

  /** Puesto por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaPuesto | null> {
    const consulta = ex.select().from(puestosTrabajo).where(eq(puestosTrabajo.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async crear(datos: NuevoPuesto, ex: DbExecutor = this.db): Promise<FilaPuesto> {
    const [fila] = await ex.insert(puestosTrabajo).values(datos).returning();
    if (!fila) throw new Error('El INSERT de puestos_trabajo no devolvió la fila.');
    return fila;
  }

  async actualizar(id: number, cambios: Partial<NuevoPuesto>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(puestosTrabajo)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(puestosTrabajo.id, id));
  }

  /** Un lugar después del último: un puesto nuevo sin `orden` se asigna al final. */
  async siguienteOrden(ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex.select({ maximo: max(puestosTrabajo.orden) }).from(puestosTrabajo);
    return (fila?.maximo ?? 0) + 1;
  }
}
