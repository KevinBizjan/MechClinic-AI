import { and, eq, isNull } from 'drizzle-orm';
import { titularidades } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaTitularidad = typeof titularidades.$inferSelect;
export type NuevaTitularidad = typeof titularidades.$inferInsert;

export class TitularidadesRepository {
  constructor(private readonly db: Db) {}

  /** Sin `desde`, usa el default de la BD (`current_date`): el alta de un vehículo es "hoy". */
  async crear(datos: NuevaTitularidad, ex: DbExecutor = this.db): Promise<FilaTitularidad> {
    const [fila] = await ex.insert(titularidades).values(datos).returning();
    if (!fila) throw new Error('El INSERT de titularidades no devolvió la fila.');
    return fila;
  }

  /** Titularidad vigente (`hasta IS NULL`). Con `bloquear`, `FOR UPDATE` para serializar una transferencia. */
  async vigenteDe(
    vehiculoId: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaTitularidad | null> {
    const consulta = ex
      .select()
      .from(titularidades)
      .where(and(eq(titularidades.vehiculoId, vehiculoId), isNull(titularidades.hasta)));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async cerrar(id: number, hasta: string, ex: DbExecutor = this.db): Promise<void> {
    await ex.update(titularidades).set({ hasta }).where(eq(titularidades.id, id));
  }
}
