import { and, asc, eq, gt, inArray, ne, or, sql } from 'drizzle-orm';
import { puestosTrabajo, turnos } from '../../db/schema';
import { type Rango, serializarRango } from '../../shared/time';
import type { Db, DbExecutor } from '../../shared/types';
import { ESTADOS_QUE_OCUPAN_PUESTO } from './domain/turno-estados';

export type FilaTurno = typeof turnos.$inferSelect;

export interface TurnoConPuesto {
  turno: FilaTurno;
  puesto: { id: number; codigo: string; nombre: string };
}

// Una pre-reserva vencida deja de ocupar el puesto aunque el job que la pasa a EXPIRADO todavía no haya corrido.
const ocupaPuesto = (ahora: Date) =>
  and(
    inArray(turnos.estado, [...ESTADOS_QUE_OCUPAN_PUESTO]),
    or(ne(turnos.estado, 'PRE_RESERVADO'), gt(turnos.expiraEn, ahora)),
  );

export class TurnosRepository {
  constructor(private readonly db: Db) {}

  private conPuesto(ex: DbExecutor) {
    return ex
      .select({
        turno: turnos,
        puesto: { id: puestosTrabajo.id, codigo: puestosTrabajo.codigo, nombre: puestosTrabajo.nombre },
      })
      .from(turnos)
      .innerJoin(puestosTrabajo, eq(puestosTrabajo.id, turnos.puestoId));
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
      .orderBy(sql`lower(${turnos.rango})`, asc(turnos.id));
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
      .orderBy(sql`lower(${turnos.rango})`, asc(turnos.id));
  }
}
