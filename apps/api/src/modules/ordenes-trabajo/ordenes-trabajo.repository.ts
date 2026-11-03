import type { EstadoOT } from '@taller/shared';
import { and, asc, count, desc, eq, inArray, max, sql } from 'drizzle-orm';
import { ordenesTrabajo, otHistorialEstados } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaOT = typeof ordenesTrabajo.$inferSelect;
export type NuevaOT = typeof ordenesTrabajo.$inferInsert;
export type FilaHistorialOT = typeof otHistorialEstados.$inferSelect;
export type NuevoHistorialOT = typeof otHistorialEstados.$inferInsert;

export interface FiltrosOrdenesTrabajo {
  estados?: EstadoOT[] | undefined;
  mecanicoId?: number | undefined;
  /** Un CLIENTE sólo ve las suyas (CLAUDE.md §6); `undefined` para ADMIN/MECANICO, que ven todas. */
  clienteId?: number | undefined;
  page: number;
  pageSize: number;
}

export class OrdenesTrabajoRepository {
  constructor(private readonly db: Db) {}

  /** OT por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(id: number, ex: DbExecutor = this.db, { bloquear = false } = {}): Promise<FilaOT | null> {
    const consulta = ex.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  /** Tablero del taller: filtra por estado y mecánico, de ingreso más reciente a más antiguo. */
  async buscar(
    filtros: FiltrosOrdenesTrabajo,
    ex: DbExecutor = this.db,
  ): Promise<{ filas: FilaOT[]; total: number }> {
    const { estados, mecanicoId, clienteId, page, pageSize } = filtros;
    const donde = and(
      estados ? inArray(ordenesTrabajo.estado, estados) : undefined,
      mecanicoId === undefined ? undefined : eq(ordenesTrabajo.mecanicoId, mecanicoId),
      clienteId === undefined ? undefined : eq(ordenesTrabajo.clienteId, clienteId),
    );

    const filas = await ex
      .select()
      .from(ordenesTrabajo)
      .where(donde)
      .orderBy(desc(ordenesTrabajo.ingresadoEn), desc(ordenesTrabajo.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [totales] = await ex.select({ total: count() }).from(ordenesTrabajo).where(donde);
    return { filas, total: totales?.total ?? 0 };
  }

  async crear(datos: NuevaOT, ex: DbExecutor = this.db): Promise<FilaOT> {
    const [fila] = await ex.insert(ordenesTrabajo).values(datos).returning();
    if (!fila) throw new Error('El INSERT de ordenes_trabajo no devolvió la fila.');
    return fila;
  }

  /** Las transiciones de estado pasan por acá: `cambios` siempre incluye `estado` y, cuando corresponde, sus fechas. */
  async actualizar(id: number, cambios: Partial<NuevaOT>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(ordenesTrabajo)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(ordenesTrabajo.id, id));
  }

  async agregarHistorial(datos: NuevoHistorialOT, ex: DbExecutor = this.db): Promise<void> {
    await ex.insert(otHistorialEstados).values(datos);
  }

  /** Historial completo de la OT, del más viejo al más nuevo (docs/requisitos/02 §3). */
  async historialDe(otId: number, ex: DbExecutor = this.db): Promise<FilaHistorialOT[]> {
    return ex
      .select()
      .from(otHistorialEstados)
      .where(eq(otHistorialEstados.otId, otId))
      .orderBy(asc(otHistorialEstados.creadoEn), asc(otHistorialEstados.id));
  }

  /** OTs `ENTREGADO` del vehículo, de la entrega más reciente a la más antigua (H-1 de docs/requisitos/03). */
  async entregadasDeVehiculo(vehiculoId: number, ex: DbExecutor = this.db): Promise<FilaOT[]> {
    return ex
      .select()
      .from(ordenesTrabajo)
      .where(and(eq(ordenesTrabajo.vehiculoId, vehiculoId), eq(ordenesTrabajo.estado, 'ENTREGADO')))
      .orderBy(desc(ordenesTrabajo.entregadoEn), desc(ordenesTrabajo.id));
  }

  /** `max(km_ingreso)` del vehículo: el km actual es derivado, nunca se guarda (docs/03 §4, ADR-009). */
  async ultimoKmDe(vehiculoId: number, ex: DbExecutor = this.db): Promise<number | null> {
    const [fila] = await ex
      .select({ maximo: max(ordenesTrabajo.kmIngreso) })
      .from(ordenesTrabajo)
      .where(eq(ordenesTrabajo.vehiculoId, vehiculoId));
    return fila?.maximo ?? null;
  }
}
