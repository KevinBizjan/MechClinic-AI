import { asc, eq } from 'drizzle-orm';
import { horariosHabiles } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaHorarioHabil = typeof horariosHabiles.$inferSelect;
export type NuevoHorarioHabil = typeof horariosHabiles.$inferInsert;

export class HorariosHabilesRepository {
  constructor(private readonly db: Db) {}

  /** De lunes a domingo, y dentro del día por hora de apertura. */
  async listar(ex: DbExecutor = this.db): Promise<FilaHorarioHabil[]> {
    return ex
      .select()
      .from(horariosHabiles)
      .orderBy(asc(horariosHabiles.diaSemana), asc(horariosHabiles.horaDesde));
  }

  async delDia(diaSemana: number, ex: DbExecutor = this.db): Promise<FilaHorarioHabil[]> {
    return ex
      .select()
      .from(horariosHabiles)
      .where(eq(horariosHabiles.diaSemana, diaSemana))
      .orderBy(asc(horariosHabiles.horaDesde));
  }

  async crear(datos: NuevoHorarioHabil, ex: DbExecutor = this.db): Promise<FilaHorarioHabil> {
    const [fila] = await ex.insert(horariosHabiles).values(datos).returning();
    if (!fila) throw new Error('El INSERT de horarios_habiles no devolvió la fila.');
    return fila;
  }

  /** `false` si no existía. */
  async eliminar(id: number, ex: DbExecutor = this.db): Promise<boolean> {
    const filas = await ex
      .delete(horariosHabiles)
      .where(eq(horariosHabiles.id, id))
      .returning({ id: horariosHabiles.id });
    return filas.length > 0;
  }
}
