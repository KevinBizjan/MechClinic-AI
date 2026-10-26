import { eq, sql } from 'drizzle-orm';
import { otInspeccionesIngreso } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export type FilaInspeccion = typeof otInspeccionesIngreso.$inferSelect;
export type NuevaInspeccion = typeof otInspeccionesIngreso.$inferInsert;

export class OtInspeccionesRepository {
  constructor(private readonly db: Db) {}

  async buscarPorOt(otId: number, ex: DbExecutor = this.db): Promise<FilaInspeccion | null> {
    const [fila] = await ex.select().from(otInspeccionesIngreso).where(eq(otInspeccionesIngreso.otId, otId));
    return fila ?? null;
  }

  /**
   * Crea o reemplaza la única inspección de la OT (docs/requisitos/02 OT-7): `INSERT … ON CONFLICT (ot_id) DO
   * UPDATE`. En el MVP no se guarda historial de cambios: una corrección pisa el valor anterior.
   */
  async guardar(datos: NuevaInspeccion, ex: DbExecutor = this.db): Promise<FilaInspeccion> {
    const [fila] = await ex
      .insert(otInspeccionesIngreso)
      .values(datos)
      .onConflictDoUpdate({
        target: otInspeccionesIngreso.otId,
        set: {
          temperaturaRefrigeranteC: datos.temperaturaRefrigeranteC,
          presionAceiteBar: datos.presionAceiteBar,
          voltajeBateriaV: datos.voltajeBateriaV,
          codigosObd: datos.codigosObd,
          registradoPor: datos.registradoPor,
          actualizadoEn: sql`now()`,
        },
      })
      .returning();
    if (!fila) throw new Error('El INSERT de ot_inspecciones_ingreso no devolvió la fila.');
    return fila;
  }
}
