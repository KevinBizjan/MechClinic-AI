import type { TipoDocumento } from '@taller/shared';
import { and, asc, count, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { clientes } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaCliente = typeof clientes.$inferSelect;
export type NuevoCliente = typeof clientes.$inferInsert;

export interface FiltrosClientes {
  /** Documento, nombre, apellido o email (un solo buscador, V-4: alcanza para encontrar un documento). */
  q?: string | undefined;
  page: number;
  pageSize: number;
}

// El texto del usuario va como parámetro; se escapan los comodines para que "%" o "_" se busquen literales.
const patronDeBusqueda = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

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

  /** Cliente por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaCliente | null> {
    const consulta = ex.select().from(clientes).where(eq(clientes.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async buscarPorIds(ids: number[], ex: DbExecutor = this.db): Promise<FilaCliente[]> {
    if (ids.length === 0) return [];
    return ex.select().from(clientes).where(inArray(clientes.id, ids));
  }

  async actualizar(id: number, cambios: Partial<NuevoCliente>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(clientes)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(clientes.id, id));
  }

  /** "Habilitar acceso web" (M3-P2): vincula la cuenta recién creada con el cliente en mostrador. */
  async guardarUsuarioId(id: number, usuarioId: number, ex: DbExecutor = this.db): Promise<void> {
    await ex.update(clientes).set({ usuarioId }).where(eq(clientes.id, id));
  }

  async buscar(
    { q, page, pageSize }: FiltrosClientes,
    ex: DbExecutor = this.db,
  ): Promise<{ filas: FilaCliente[]; total: number }> {
    const patron = q ? patronDeBusqueda(q) : null;
    // `nombreCompleto` es una columna generada en la BD (migración 0007), con su propio índice GIN trgm: así
    // el filtro coincide exactamente con la expresión indexada (M9-P2, RNF2).
    const filtro = patron
      ? or(
          ilike(clientes.nroDocumento, patron),
          ilike(clientes.nombreCompleto, patron),
          ilike(clientes.email, patron),
        )
      : undefined;

    const [filas, totales] = await Promise.all([
      ex
        .select()
        .from(clientes)
        .where(filtro)
        .orderBy(asc(clientes.nombre))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      ex.select({ total: count() }).from(clientes).where(filtro),
    ]);
    return { filas, total: totales[0]?.total ?? 0 };
  }
}
