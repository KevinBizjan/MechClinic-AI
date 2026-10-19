import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { clientes, titularidades, vehiculos } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaVehiculo = typeof vehiculos.$inferSelect;
export type NuevoVehiculo = typeof vehiculos.$inferInsert;

export interface TitularVehiculo {
  clienteId: number;
  nombre: string;
  apellido: string | null;
}

/** Vehículo + su titular vigente (join), la forma que necesita toda ficha técnica (docs/requisitos/01 §2). */
export interface FichaVehiculo {
  vehiculo: FilaVehiculo;
  titular: TitularVehiculo | null;
}

export class VehiculosRepository {
  constructor(private readonly db: Db) {}

  async buscarPorPatente(patente: string, ex: DbExecutor = this.db): Promise<FilaVehiculo | null> {
    const [fila] = await ex.select().from(vehiculos).where(eq(vehiculos.patente, patente)).limit(1);
    return fila ?? null;
  }

  /** Vehículo por id. Con `bloquear`, `FOR UPDATE` dentro de la transacción del servicio. */
  async buscarPorId(
    id: number,
    ex: DbExecutor = this.db,
    { bloquear = false } = {},
  ): Promise<FilaVehiculo | null> {
    const consulta = ex.select().from(vehiculos).where(eq(vehiculos.id, id));
    const [fila] = bloquear ? await consulta.for('update') : await consulta;
    return fila ?? null;
  }

  async buscarPorIds(ids: number[], ex: DbExecutor = this.db): Promise<FilaVehiculo[]> {
    if (ids.length === 0) return [];
    return ex.select().from(vehiculos).where(inArray(vehiculos.id, ids));
  }

  async crear(datos: NuevoVehiculo, ex: DbExecutor = this.db): Promise<FilaVehiculo> {
    const [fila] = await ex.insert(vehiculos).values(datos).returning();
    if (!fila) throw new Error('El INSERT de vehiculos no devolvió la fila.');
    return fila;
  }

  async actualizar(id: number, cambios: Partial<NuevoVehiculo>, ex: DbExecutor = this.db): Promise<void> {
    if (Object.keys(cambios).length === 0) return;
    await ex
      .update(vehiculos)
      .set({ ...cambios, actualizadoEn: sql`now()` })
      .where(eq(vehiculos.id, id));
  }

  /** Ficha técnica: vehículo + titular vigente. `titular: null` sólo si el vehículo no tiene uno (no debería). */
  async conTitularVigente(id: number, ex: DbExecutor = this.db): Promise<FichaVehiculo | null> {
    const [fila] = await ex
      .select({ vehiculo: vehiculos, titular: clientes })
      .from(vehiculos)
      .leftJoin(titularidades, and(eq(titularidades.vehiculoId, vehiculos.id), isNull(titularidades.hasta)))
      .leftJoin(clientes, eq(clientes.id, titularidades.clienteId))
      .where(eq(vehiculos.id, id))
      .limit(1);
    if (!fila) return null;
    return {
      vehiculo: fila.vehiculo,
      titular: fila.titular && {
        clienteId: fila.titular.id,
        nombre: fila.titular.nombre,
        apellido: fila.titular.apellido,
      },
    };
  }

  /** Vehículos de los que `clienteId` es titular vigente (para "Mis vehículos" y la ficha del cliente). */
  async listarDeCliente(clienteId: number, ex: DbExecutor = this.db): Promise<FilaVehiculo[]> {
    const filas = await ex
      .select({ vehiculo: vehiculos })
      .from(vehiculos)
      .innerJoin(titularidades, and(eq(titularidades.vehiculoId, vehiculos.id), isNull(titularidades.hasta)))
      .where(eq(titularidades.clienteId, clienteId))
      .orderBy(asc(vehiculos.patente));
    return filas.map((fila) => fila.vehiculo);
  }
}
