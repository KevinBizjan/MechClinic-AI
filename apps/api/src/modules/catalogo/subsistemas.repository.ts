import { asc, eq, inArray } from 'drizzle-orm';
import { subsistemas } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaSubsistema = typeof subsistemas.$inferSelect;

export class SubsistemasRepository {
  constructor(private readonly db: Db) {}

  async listarActivos(ex: DbExecutor = this.db): Promise<FilaSubsistema[]> {
    return ex.select().from(subsistemas).where(eq(subsistemas.activo, true)).orderBy(asc(subsistemas.nombre));
  }

  async buscarPorId(id: number, ex: DbExecutor = this.db): Promise<FilaSubsistema | null> {
    const [fila] = await ex.select().from(subsistemas).where(eq(subsistemas.id, id));
    return fila ?? null;
  }

  async buscarPorIds(ids: number[], ex: DbExecutor = this.db): Promise<FilaSubsistema[]> {
    if (ids.length === 0) return [];
    return ex.select().from(subsistemas).where(inArray(subsistemas.id, ids));
  }
}
