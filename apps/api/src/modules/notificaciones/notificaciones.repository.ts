import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { notificaciones } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaNotificacion = typeof notificaciones.$inferSelect;
export type NuevaNotificacion = typeof notificaciones.$inferInsert;

export interface FiltrosNotificaciones {
  soloNoLeidas: boolean;
  page: number;
  pageSize: number;
}

export class NotificacionesRepository {
  constructor(private readonly db: Db) {}

  async crear(datos: NuevaNotificacion, ex: DbExecutor = this.db): Promise<FilaNotificacion> {
    const [fila] = await ex.insert(notificaciones).values(datos).returning();
    if (!fila) throw new Error('El INSERT de notificaciones no devolvió la fila.');
    return fila;
  }

  /** Las de un usuario, de la más nueva a la más vieja. */
  async listarDeUsuario(
    usuarioId: number,
    { soloNoLeidas, page, pageSize }: FiltrosNotificaciones,
    ex: DbExecutor = this.db,
  ): Promise<{ filas: FilaNotificacion[]; total: number }> {
    const donde = and(
      eq(notificaciones.usuarioId, usuarioId),
      soloNoLeidas ? isNull(notificaciones.leidaEn) : undefined,
    );
    const filas = await ex
      .select()
      .from(notificaciones)
      .where(donde)
      .orderBy(desc(notificaciones.creadoEn), desc(notificaciones.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [totales] = await ex.select({ total: count() }).from(notificaciones).where(donde);
    return { filas, total: totales?.total ?? 0 };
  }

  async contarNoLeidas(usuarioId: number, ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex
      .select({ total: count() })
      .from(notificaciones)
      .where(and(eq(notificaciones.usuarioId, usuarioId), isNull(notificaciones.leidaEn)));
    return fila?.total ?? 0;
  }

  /**
   * Marca como leída una notificación del usuario; una ya leída conserva su fecha original. `null` si no
   * existe o es de otro: el filtro por dueño va en el propio UPDATE.
   */
  async marcarLeida(
    id: number,
    usuarioId: number,
    ex: DbExecutor = this.db,
  ): Promise<FilaNotificacion | null> {
    const [fila] = await ex
      .update(notificaciones)
      .set({ leidaEn: sql`coalesce(${notificaciones.leidaEn}, now())` })
      .where(and(eq(notificaciones.id, id), eq(notificaciones.usuarioId, usuarioId)))
      .returning();
    return fila ?? null;
  }

  /** Devuelve cuántas estaban sin leer. */
  async marcarTodasLeidas(usuarioId: number, ex: DbExecutor = this.db): Promise<number> {
    const filas = await ex
      .update(notificaciones)
      .set({ leidaEn: sql`now()` })
      .where(and(eq(notificaciones.usuarioId, usuarioId), isNull(notificaciones.leidaEn)))
      .returning({ id: notificaciones.id });
    return filas.length;
  }
}
