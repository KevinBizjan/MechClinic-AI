import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { presupuestoItems, presupuestoRenglones, presupuestos } from '../../db/schema';
import type { FechaLocal } from '../../shared/time';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaPresupuesto = typeof presupuestos.$inferSelect;
export type NuevoPresupuesto = typeof presupuestos.$inferInsert;

/** `v_presupuesto_totales` (docs/03 §4), siempre como string decimal. */
export interface FilaTotalesPresupuesto {
  totalGeneral: string;
  totalRojo: string;
  totalAmarillo: string;
  totalVerde: string;
  totalRepuestos: string;
  totalManoObra: string;
  totalAprobado: string;
}

// Presupuestos "en curso" (ux_presupuesto_en_curso): a lo sumo uno por OT.
const EN_CURSO = ['BORRADOR', 'EMITIDO'] as const;

// M5 completa este repositorio con el editor de presupuestos; por ahora sólo tiene lo que necesita el job de
// vencimiento y la proyección de estado visible de la OT (ADR-017).
export class PresupuestosRepository {
  constructor(private readonly db: Db) {}

  /** Presupuesto por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaPresupuesto | null> {
    const consulta = ex.select().from(presupuestos).where(eq(presupuestos.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async crear(datos: NuevoPresupuesto, ex: DbExecutor = this.db): Promise<FilaPresupuesto> {
    const [fila] = await ex.insert(presupuestos).values(datos).returning();
    if (!fila) throw new Error('El INSERT de presupuestos no devolvió la fila.');
    return fila;
  }

  /** Emitir, anular y responder pasan por acá: `cambios` siempre incluye `estado` (M5-P5). */
  async actualizar(id: number, cambios: Partial<NuevoPresupuesto>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(presupuestos)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(presupuestos.id, id));
  }

  /**
   * Totales de `v_presupuesto_totales` (PR-5: siempre calculados, nunca tipeados). La vista parte de los
   * renglones: un presupuesto sin ninguno no tiene fila, y acá se devuelve `null` (el mapper lo deja en cero).
   */
  async totalesDe(presupuestoId: number, ex: DbExecutor = this.db): Promise<FilaTotalesPresupuesto | null> {
    const { rows } = await ex.execute(sql`
      SELECT total_general::numeric(14,2)::text    AS "totalGeneral",
             total_rojo::numeric(14,2)::text        AS "totalRojo",
             total_amarillo::numeric(14,2)::text     AS "totalAmarillo",
             total_verde::numeric(14,2)::text        AS "totalVerde",
             total_repuestos::numeric(14,2)::text    AS "totalRepuestos",
             total_mano_obra::numeric(14,2)::text    AS "totalManoObra",
             total_aprobado::numeric(14,2)::text     AS "totalAprobado"
      FROM v_presupuesto_totales
      WHERE presupuesto_id = ${presupuestoId}
    `);
    return (rows[0] as FilaTotalesPresupuesto | undefined) ?? null;
  }

  /** Pasa a VENCIDO los EMITIDO cuya vigencia terminó antes de `hoy`. Idempotente: devuelve cuántos pasaron. */
  async vencerEmitidosVencidos(hoy: FechaLocal, ex: DbExecutor = this.db): Promise<number> {
    const filas = await ex
      .update(presupuestos)
      .set({ estado: 'VENCIDO', actualizadoEn: sql`now()` })
      .where(and(eq(presupuestos.estado, 'EMITIDO'), lt(presupuestos.validoHasta, hoy)))
      .returning({ id: presupuestos.id });
    return filas.length;
  }

  /** El presupuesto en curso de una OT, si hay uno; a lo sumo uno por `ux_presupuesto_en_curso`. */
  async enCursoDeOt(otId: number, ex: DbExecutor = this.db): Promise<FilaPresupuesto | null> {
    const [fila] = await ex
      .select()
      .from(presupuestos)
      .where(and(eq(presupuestos.otId, otId), inArray(presupuestos.estado, EN_CURSO)));
    return fila ?? null;
  }

  /** Igual que `enCursoDeOt`, para varias OT a la vez (tablero del taller). */
  async enCursoDeOts(otIds: number[], ex: DbExecutor = this.db): Promise<Map<number, FilaPresupuesto>> {
    if (otIds.length === 0) return new Map();
    const filas = await ex
      .select()
      .from(presupuestos)
      .where(and(inArray(presupuestos.otId, otIds), inArray(presupuestos.estado, EN_CURSO)));
    return new Map(filas.map((fila) => [fila.otId, fila]));
  }

  /**
   * Ids de `presupuesto_items` de renglones `APROBADO` de cualquier presupuesto de la OT (OT-4 de
   * docs/requisitos/02): `finalizar` exige que cada uno tenga su `ot_item` cargado.
   */
  async itemsAprobadosDeOt(otId: number, ex: DbExecutor = this.db): Promise<number[]> {
    const filas = await ex
      .select({ id: presupuestoItems.id })
      .from(presupuestoItems)
      .innerJoin(presupuestoRenglones, eq(presupuestoRenglones.id, presupuestoItems.renglonId))
      .innerJoin(presupuestos, eq(presupuestos.id, presupuestoRenglones.presupuestoId))
      .where(and(eq(presupuestos.otId, otId), eq(presupuestoRenglones.decision, 'APROBADO')));
    return filas.map(({ id }) => id);
  }
}
