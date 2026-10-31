import { and, asc, count, eq } from 'drizzle-orm';
import { mensajesIa } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaMensajeIa = typeof mensajesIa.$inferSelect;
export type NuevoMensajeIa = typeof mensajesIa.$inferInsert;

export class MensajesIaRepository {
  constructor(private readonly db: Db) {}

  async crear(datos: NuevoMensajeIa, ex: DbExecutor = this.db): Promise<FilaMensajeIa> {
    const [fila] = await ex.insert(mensajesIa).values(datos).returning();
    if (!fila) throw new Error('Integridad: el INSERT de mensajes_ia no devolvió ninguna fila.');
    return fila;
  }

  async listarDeConversacion(conversacionId: number, ex: DbExecutor = this.db): Promise<FilaMensajeIa[]> {
    return ex
      .select()
      .from(mensajesIa)
      .where(eq(mensajesIa.conversacionId, conversacionId))
      .orderBy(asc(mensajesIa.id));
  }

  /** Cuántos mensajes mandó el CLIENTE en esta conversación (docs/04 §7.6: máximo 12). */
  async contarDelCliente(conversacionId: number, ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex
      .select({ total: count() })
      .from(mensajesIa)
      .where(and(eq(mensajesIa.conversacionId, conversacionId), eq(mensajesIa.autor, 'CLIENTE')));
    return fila?.total ?? 0;
  }
}
