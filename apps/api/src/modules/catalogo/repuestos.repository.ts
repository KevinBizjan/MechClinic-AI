import { and, asc, count, eq, ilike, or, sql } from 'drizzle-orm';
import { repuestos } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaRepuesto = typeof repuestos.$inferSelect;
export type NuevoRepuesto = typeof repuestos.$inferInsert;

export interface FiltrosRepuestos {
  activo?: boolean | undefined;
  q?: string | undefined;
  page: number;
  pageSize: number;
}

// El texto del usuario va como parámetro; se escapan los comodines para que "%" o "_" se busquen literales.
const patronDeBusqueda = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export class RepuestosRepository {
  constructor(private readonly db: Db) {}

  async listar(
    filtros: FiltrosRepuestos,
    ex: DbExecutor = this.db,
  ): Promise<{ filas: FilaRepuesto[]; total: number }> {
    const { activo, q, page, pageSize } = filtros;
    const filtro = and(
      activo === undefined ? undefined : eq(repuestos.activo, activo),
      q
        ? or(ilike(repuestos.codigo, patronDeBusqueda(q)), ilike(repuestos.descripcion, patronDeBusqueda(q)))
        : undefined,
    );

    const [filas, totales] = await Promise.all([
      ex
        .select()
        .from(repuestos)
        .where(filtro)
        .orderBy(asc(repuestos.descripcion))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      ex.select({ total: count() }).from(repuestos).where(filtro),
    ]);
    return { filas, total: totales[0]?.total ?? 0 };
  }

  /** Repuesto por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaRepuesto | null> {
    const consulta = ex.select().from(repuestos).where(eq(repuestos.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async crear(datos: NuevoRepuesto, ex: DbExecutor = this.db): Promise<FilaRepuesto> {
    const [fila] = await ex.insert(repuestos).values(datos).returning();
    if (!fila) throw new Error('El INSERT de repuestos no devolvió la fila.');
    return fila;
  }

  async actualizar(id: number, cambios: Partial<NuevoRepuesto>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(repuestos)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(repuestos.id, id));
  }
}
