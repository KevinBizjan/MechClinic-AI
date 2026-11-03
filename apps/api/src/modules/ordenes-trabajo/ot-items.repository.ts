import { asc, eq, inArray, sql } from 'drizzle-orm';
import { otItems } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaOtItem = typeof otItems.$inferSelect;
export type NuevoOtItem = typeof otItems.$inferInsert;

export class OtItemsRepository {
  constructor(private readonly db: Db) {}

  /**
   * De los ids de `presupuesto_items` dados, cuáles ya tienen su `ot_item` cargado (trazabilidad cotizado →
   * ejecutado, OT-4 de docs/requisitos/02).
   */
  async presupuestoItemIdsEjecutados(ids: number[], ex: DbExecutor = this.db): Promise<Set<number>> {
    if (ids.length === 0) return new Set();
    const filas = await ex
      .select({ presupuestoItemId: otItems.presupuestoItemId })
      .from(otItems)
      .where(inArray(otItems.presupuestoItemId, ids));
    return new Set(
      filas.flatMap(({ presupuestoItemId }) => (presupuestoItemId === null ? [] : [presupuestoItemId])),
    );
  }

  /** Copia un ítem aprobado a `ot_items` (OT-2): `presupuestoItemId` es único, así que copiarlo dos veces es 409. */
  async crear(datos: NuevoOtItem, ex: DbExecutor = this.db): Promise<FilaOtItem> {
    const [fila] = await ex.insert(otItems).values(datos).returning();
    if (!fila) throw new Error('El INSERT de ot_items no devolvió la fila.');
    return fila;
  }

  /** Ítem por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaOtItem | null> {
    const consulta = ex.select().from(otItems).where(eq(otItems.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  /** H-2: la observación del mecánico es `descripcion`; sólo se edita con la OT abierta (lo valida el servicio). */
  async actualizarDescripcion(
    id: number,
    descripcion: string,
    ex: DbExecutor = this.db,
  ): Promise<FilaOtItem> {
    const [fila] = await ex
      .update(otItems)
      .set({ descripcion, actualizadoEn: sql`now()` })
      .where(eq(otItems.id, id))
      .returning();
    if (!fila) throw new Error(`Integridad: el ítem ${id} desapareció dentro de su transacción.`);
    return fila;
  }

  /** Los ítems de varias OTs, en el orden en que se cargaron: el historial los agrupa por orden y subsistema. */
  async listarDeOts(otIds: number[], ex: DbExecutor = this.db): Promise<FilaOtItem[]> {
    if (otIds.length === 0) return [];
    return ex.select().from(otItems).where(inArray(otItems.otId, otIds)).orderBy(asc(otItems.id));
  }

  /** Los consumos reales de una OT, para el PDF (M5-P9, docs/02 §9.4 `OrdenTrabajoPdf`). */
  async listarDeOt(otId: number, ex: DbExecutor = this.db): Promise<FilaOtItem[]> {
    return ex.select().from(otItems).where(eq(otItems.otId, otId));
  }

  /** Suma de `subtotal` en SQL (nunca en JS): evita precisión de punto flotante en el total del PDF. */
  async totalDe(otId: number, ex: DbExecutor = this.db): Promise<string> {
    const { rows } = await ex.execute(sql`
      SELECT COALESCE(SUM(subtotal), 0)::numeric(14,2)::text AS total
      FROM ot_items
      WHERE ot_id = ${otId}
    `);
    return (rows[0] as { total: string } | undefined)?.total ?? '0.00';
  }
}
