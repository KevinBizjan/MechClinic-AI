import { and, asc, eq, ilike } from 'drizzle-orm';
import { intervalosMantenimiento, repuestos, subsistemas } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaIntervalo = typeof intervalosMantenimiento.$inferSelect;
export type NuevoIntervalo = typeof intervalosMantenimiento.$inferInsert;

/** Un intervalo con el subsistema y el repuesto vinculado ya resueltos (join dentro del mismo módulo). */
export interface IntervaloConReferencias {
  intervalo: FilaIntervalo;
  subsistema: { id: number; codigo: string; nombre: string };
  repuesto: { id: number; codigo: string; descripcion: string } | null;
}

export interface FiltrosIntervalos {
  activo?: boolean | undefined;
  subsistemaId?: number | undefined;
  q?: string | undefined;
}

// El texto del usuario va como parámetro; se escapan los comodines para que "%" o "_" se busquen literales.
const patronDeBusqueda = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export class IntervalosRepository {
  constructor(private readonly db: Db) {}

  private consulta(ex: DbExecutor) {
    return ex
      .select({
        intervalo: intervalosMantenimiento,
        subsistema: { id: subsistemas.id, codigo: subsistemas.codigo, nombre: subsistemas.nombre },
        repuesto: { id: repuestos.id, codigo: repuestos.codigo, descripcion: repuestos.descripcion },
      })
      .from(intervalosMantenimiento)
      .innerJoin(subsistemas, eq(subsistemas.id, intervalosMantenimiento.subsistemaId))
      .leftJoin(repuestos, eq(repuestos.id, intervalosMantenimiento.repuestoId));
  }

  async listar(filtros: FiltrosIntervalos, ex: DbExecutor = this.db): Promise<IntervaloConReferencias[]> {
    const { activo, subsistemaId, q } = filtros;
    return this.consulta(ex)
      .where(
        and(
          activo === undefined ? undefined : eq(intervalosMantenimiento.activo, activo),
          subsistemaId === undefined ? undefined : eq(intervalosMantenimiento.subsistemaId, subsistemaId),
          q ? ilike(intervalosMantenimiento.nombre, patronDeBusqueda(q)) : undefined,
        ),
      )
      .orderBy(asc(intervalosMantenimiento.nombre), asc(intervalosMantenimiento.id));
  }

  /** Intervalo por id. Con `bloquear`, `FOR UPDATE` sobre la fila del intervalo dentro de la transacción. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<IntervaloConReferencias | null> {
    if (bloquear) {
      // `FOR UPDATE` con LEFT JOIN no se puede aplicar a la parte nullable: se bloquea sólo la tabla propia.
      await ex
        .select({ id: intervalosMantenimiento.id })
        .from(intervalosMantenimiento)
        .where(eq(intervalosMantenimiento.id, id))
        .for('update');
    }
    const [fila] = await this.consulta(ex).where(eq(intervalosMantenimiento.id, id));
    return fila ?? null;
  }

  async crear(datos: NuevoIntervalo, ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex
      .insert(intervalosMantenimiento)
      .values(datos)
      .returning({ id: intervalosMantenimiento.id });
    if (!fila) throw new Error('El INSERT de intervalos_mantenimiento no devolvió la fila.');
    return fila.id;
  }

  async actualizar(id: number, cambios: Partial<NuevoIntervalo>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex.update(intervalosMantenimiento).set(cambios).where(eq(intervalosMantenimiento.id, id));
  }
}
