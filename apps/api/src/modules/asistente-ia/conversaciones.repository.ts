import { and, count, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { conversacionesIa } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaConversacion = typeof conversacionesIa.$inferSelect;
export type NuevaConversacion = typeof conversacionesIa.$inferInsert;
export type CambiosConversacion = Partial<Pick<NuevaConversacion, 'estado' | 'ficha'>>;

export class ConversacionesRepository {
  constructor(private readonly db: Db) {}

  async crear(datos: NuevaConversacion, ex: DbExecutor = this.db): Promise<FilaConversacion> {
    const [fila] = await ex.insert(conversacionesIa).values(datos).returning();
    if (!fila) throw new Error('Integridad: el INSERT de conversaciones_ia no devolvió ninguna fila.');
    return fila;
  }

  /** `bloquear`: lee con `FOR UPDATE` dentro de la transacción que va a decidir la transición (CLAUDE.md §4). */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false }: { bloquear?: boolean } = {},
  ): Promise<FilaConversacion | null> {
    const consulta = ex.select().from(conversacionesIa).where(eq(conversacionesIa.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async actualizar(
    id: number,
    cambios: CambiosConversacion,
    ex: DbExecutor = this.db,
  ): Promise<FilaConversacion> {
    const [fila] = await ex
      .update(conversacionesIa)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(conversacionesIa.id, id))
      .returning();
    if (!fila) throw new Error(`Integridad: la conversación ${id} desapareció al actualizarla.`);
    return fila;
  }

  /** Conversaciones de TRIAJE que este cliente creó desde `desde` (docs/04 §8: máximo 3 activas por día). */
  async contarCreadasDesde(clienteId: number, desde: Date, ex: DbExecutor = this.db): Promise<number> {
    const [fila] = await ex
      .select({ total: count() })
      .from(conversacionesIa)
      .where(
        and(
          eq(conversacionesIa.clienteId, clienteId),
          eq(conversacionesIa.tipo, 'TRIAJE'),
          gte(conversacionesIa.creadoEn, desde),
        ),
      );
    return fila?.total ?? 0;
  }

  /**
   * Pasa a ABANDONADA las conversaciones abiertas (ACTIVA o con el triaje completo) sin actividad desde antes de
   * `limite`. La actividad es `actualizado_en`: cada mensaje la toca. Idempotente.
   */
  async abandonarInactivas(limite: Date, ex: DbExecutor = this.db): Promise<number> {
    const filas = await ex
      .update(conversacionesIa)
      .set({ estado: 'ABANDONADA', actualizadoEn: sql`now()` })
      .where(
        and(
          inArray(conversacionesIa.estado, ['ACTIVA', 'TRIAJE_COMPLETO']),
          lt(conversacionesIa.actualizadoEn, limite),
        ),
      )
      .returning({ id: conversacionesIa.id });
    return filas.length;
  }
}
