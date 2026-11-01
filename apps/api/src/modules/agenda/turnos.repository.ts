import type { EstadoTurno, Severidad } from '@taller/shared';
import { and, asc, count, desc, eq, gt, inArray, lte, ne, or, sql } from 'drizzle-orm';
import { puestosTrabajo, triajes, turnos } from '../../db/schema';
import { type Rango, serializarRango } from '../../shared/time';
import type { Db, DbExecutor } from '../../shared/types';
import { ESTADOS_QUE_OCUPAN_PUESTO } from './domain/turno-estados';

export type FilaTurno = typeof turnos.$inferSelect;
export type NuevoTurno = typeof turnos.$inferInsert;
export type CambiosTurno = Partial<NuevoTurno>;

export interface TurnoConPuesto {
  turno: FilaTurno;
  puesto: { id: number; codigo: string; nombre: string };
  // `null` en los turnos de mostrador y de la web: sólo los de AGENTE_IA llevan un triaje (ck_turno_origen_ia).
  triaje: { severidad: Severidad; confianza: string; resumenTecnico: string } | null;
}

export interface FiltrosTurnos {
  /** Los turnos que terminan después de este instante. */
  desde?: Date | undefined;
  /** Los que empiezan antes de este instante. */
  hasta?: Date | undefined;
  estados?: EstadoTurno[] | undefined;
  puestoId?: number | undefined;
  clienteId?: number | undefined;
  vehiculoId?: number | undefined;
  orden: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

// Una pre-reserva vencida deja de ocupar el puesto aunque el job que la pasa a EXPIRADO todavía no haya corrido.
const ocupaPuesto = (ahora: Date) =>
  and(
    inArray(turnos.estado, [...ESTADOS_QUE_OCUPAN_PUESTO]),
    or(ne(turnos.estado, 'PRE_RESERVADO'), gt(turnos.expiraEn, ahora)),
  );

const inicioDelTurno = sql`lower(${turnos.rango})`;

// Primer argumento de `pg_advisory_xact_lock`: separa estos locks de cualquier otro uso de locks consultivos.
const LOCK_PUESTO = 1;

export class TurnosRepository {
  constructor(private readonly db: Db) {}

  private conPuesto(ex: DbExecutor) {
    return ex
      .select({
        turno: turnos,
        puesto: { id: puestosTrabajo.id, codigo: puestosTrabajo.codigo, nombre: puestosTrabajo.nombre },
        triaje: {
          severidad: triajes.severidad,
          confianza: triajes.confianza,
          resumenTecnico: triajes.resumenTecnico,
        },
      })
      .from(turnos)
      .innerJoin(puestosTrabajo, eq(puestosTrabajo.id, turnos.puestoId))
      .leftJoin(triajes, eq(triajes.id, turnos.triajeId));
  }

  /**
   * Lock de transacción sobre un puesto: serializa a quienes quieren escribir turnos en él. Sin esto, dos
   * INSERT en conflicto bajo el `EXCLUDE` pueden abortar por deadlock (40P01) en vez de por 23P01, porque cada
   * uno inserta su fila y espera a la del otro. Con el lock, el segundo entra recién cuando el primero
   * confirmó, y el `EXCLUDE` lo rechaza de forma limpia. Se libera solo al terminar la transacción o el savepoint.
   */
  async bloquearPuesto(puestoId: number, ex: DbExecutor = this.db): Promise<void> {
    await ex.execute(sql`select pg_advisory_xact_lock(${LOCK_PUESTO}, ${puestoId})`);
  }

  /** Turno por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaTurno | null> {
    const consulta = ex.select().from(turnos).where(eq(turnos.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async buscarConPuesto(id: number, ex: DbExecutor = this.db): Promise<TurnoConPuesto | null> {
    const [fila] = await this.conPuesto(ex).where(eq(turnos.id, id));
    return fila ?? null;
  }

  async buscar(
    filtros: FiltrosTurnos,
    ex: DbExecutor = this.db,
  ): Promise<{ filas: TurnoConPuesto[]; total: number }> {
    const { desde, hasta, estados, puestoId, clienteId, vehiculoId, orden, page, pageSize } = filtros;
    const donde = and(
      desde ? sql`upper(${turnos.rango}) > ${desde.toISOString()}::timestamptz` : undefined,
      hasta ? sql`lower(${turnos.rango}) < ${hasta.toISOString()}::timestamptz` : undefined,
      estados ? inArray(turnos.estado, estados) : undefined,
      puestoId === undefined ? undefined : eq(turnos.puestoId, puestoId),
      clienteId === undefined ? undefined : eq(turnos.clienteId, clienteId),
      vehiculoId === undefined ? undefined : eq(turnos.vehiculoId, vehiculoId),
    );
    const sentido = orden === 'desc' ? desc : asc;

    const filas = await this.conPuesto(ex)
      .where(donde)
      .orderBy(sentido(inicioDelTurno), sentido(turnos.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    const [totales] = await ex.select({ total: count() }).from(turnos).where(donde);
    return { filas, total: totales?.total ?? 0 };
  }

  /** Turnos que ocupan su puesto y se pisan con `rango`; con `puestoId` null, los de cualquier puesto. */
  async activosQueSePisan(
    { rango, puestoId, ahora }: { rango: Rango; puestoId: number | null; ahora: Date },
    ex: DbExecutor = this.db,
  ): Promise<TurnoConPuesto[]> {
    return this.conPuesto(ex)
      .where(
        and(
          ocupaPuesto(ahora),
          sql`${turnos.rango} && ${serializarRango(rango)}::tstzrange`,
          puestoId === null ? undefined : eq(turnos.puestoId, puestoId),
        ),
      )
      .orderBy(inicioDelTurno, asc(turnos.id));
  }

  /** Turnos de un puesto que ocupan su lugar y todavía no terminaron. */
  async activosDelPuestoDesde(
    puestoId: number,
    ahora: Date,
    ex: DbExecutor = this.db,
  ): Promise<TurnoConPuesto[]> {
    return this.conPuesto(ex)
      .where(
        and(
          ocupaPuesto(ahora),
          eq(turnos.puestoId, puestoId),
          sql`upper(${turnos.rango}) > ${ahora.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(inicioDelTurno, asc(turnos.id));
  }

  async crear(datos: NuevoTurno, ex: DbExecutor = this.db): Promise<FilaTurno> {
    const [fila] = await ex.insert(turnos).values(datos).returning();
    if (!fila) throw new Error('El INSERT de turnos no devolvió la fila.');
    return fila;
  }

  async actualizar(id: number, cambios: CambiosTurno, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(turnos)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(turnos.id, id));
  }

  /**
   * Pasa a EXPIRADO las pre-reservas cuyo vencimiento ya llegó (docs/02 §7.8). Es idempotente y la corren
   * el job y, antes de leer o escribir la agenda, cada operación: así una vencida nunca bloquea un puesto.
   */
  async expirarPreReservasVencidas(ahora: Date, ex: DbExecutor = this.db): Promise<number> {
    const filas = await ex
      .update(turnos)
      .set({ estado: 'EXPIRADO', actualizadoEn: sql`now()` })
      .where(and(eq(turnos.estado, 'PRE_RESERVADO'), lte(turnos.expiraEn, ahora)))
      .returning({ id: turnos.id });
    return filas.length;
  }
}
