import { and, asc, eq, isNull, or, sql } from 'drizzle-orm';
import { bloqueosAgenda } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaBloqueo = typeof bloqueosAgenda.$inferSelect;
export type NuevoBloqueo = typeof bloqueosAgenda.$inferInsert;

export interface FiltrosBloqueos {
  /** Los bloqueos que terminan después de este instante (siguen vigentes o son futuros). */
  desde: Date;
  /** Los que empiezan antes de este instante. */
  hasta?: Date | undefined;
  /** Un puesto: sus bloqueos más los de todo el taller. */
  puestoId?: number | undefined;
}

export class BloqueosRepository {
  constructor(private readonly db: Db) {}

  async listar(
    { desde, hasta, puestoId }: FiltrosBloqueos,
    ex: DbExecutor = this.db,
  ): Promise<FilaBloqueo[]> {
    return ex
      .select()
      .from(bloqueosAgenda)
      .where(
        and(
          sql`upper(${bloqueosAgenda.rango}) > ${desde.toISOString()}::timestamptz`,
          hasta ? sql`lower(${bloqueosAgenda.rango}) < ${hasta.toISOString()}::timestamptz` : undefined,
          puestoId === undefined
            ? undefined
            : or(eq(bloqueosAgenda.puestoId, puestoId), isNull(bloqueosAgenda.puestoId)),
        ),
      )
      .orderBy(sql`lower(${bloqueosAgenda.rango})`, asc(bloqueosAgenda.id));
  }

  async crear(datos: NuevoBloqueo, ex: DbExecutor = this.db): Promise<FilaBloqueo> {
    const [fila] = await ex.insert(bloqueosAgenda).values(datos).returning();
    if (!fila) throw new Error('El INSERT de bloqueos_agenda no devolvió la fila.');
    return fila;
  }

  /** `false` si no existía. */
  async eliminar(id: number, ex: DbExecutor = this.db): Promise<boolean> {
    const filas = await ex
      .delete(bloqueosAgenda)
      .where(eq(bloqueosAgenda.id, id))
      .returning({ id: bloqueosAgenda.id });
    return filas.length > 0;
  }
}
