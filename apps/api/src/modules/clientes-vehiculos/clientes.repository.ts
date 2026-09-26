import type { TipoDocumento } from '@taller/shared';
import { and, eq } from 'drizzle-orm';
import { clientes } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaCliente = typeof clientes.$inferSelect;
export type NuevoCliente = typeof clientes.$inferInsert;

export class ClientesRepository {
  constructor(private readonly db: Db) {}

  async existePorDocumento(
    tipoDocumento: TipoDocumento,
    nroDocumento: string,
    ex: DbExecutor = this.db,
  ): Promise<boolean> {
    const [fila] = await ex
      .select({ id: clientes.id })
      .from(clientes)
      .where(and(eq(clientes.tipoDocumento, tipoDocumento), eq(clientes.nroDocumento, nroDocumento)))
      .limit(1);
    return fila !== undefined;
  }

  async crear(datos: NuevoCliente, ex: DbExecutor = this.db): Promise<FilaCliente> {
    const [fila] = await ex.insert(clientes).values(datos).returning();
    if (!fila) throw new Error('El INSERT de clientes no devolvió la fila.');
    return fila;
  }

  async buscarPorUsuario(usuarioId: number, ex: DbExecutor = this.db): Promise<FilaCliente | null> {
    const [fila] = await ex.select().from(clientes).where(eq(clientes.usuarioId, usuarioId)).limit(1);
    return fila ?? null;
  }
}
