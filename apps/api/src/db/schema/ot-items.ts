import { sql } from 'drizzle-orm';
import { check, index, integer, numeric, pgTable, smallint, text, unique } from 'drizzle-orm/pg-core';
import { repuestos, subsistemas } from './catalogo';
import { actualizadoEn, creadoEn, fkBigint, idBigint, RESTRICT, subtotal } from './columnas';
import { tipoItem } from './enums';
import { ordenesTrabajo } from './ordenes-trabajo';
import { presupuestoItems } from './presupuestos';
import { usuarios } from './usuarios';

// Vive fuera de ordenes-trabajo.ts para no crear un ciclo de importación: presupuestos depende de la OT
// y este ítem depende del ítem presupuestado.

// Consumos reales de la OT: se precargan desde los ítems aprobados y el mecánico los ajusta.
export const otItems = pgTable(
  'ot_items',
  {
    id: idBigint(),
    otId: fkBigint()
      .notNull()
      .references(() => ordenesTrabajo.id, RESTRICT),
    // Trazabilidad cotizado → ejecutado.
    presupuestoItemId: fkBigint().references(() => presupuestoItems.id, RESTRICT),
    subsistemaId: smallint()
      .notNull()
      .references(() => subsistemas.id, RESTRICT),
    tipo: tipoItem().notNull(),
    repuestoId: fkBigint().references(() => repuestos.id, RESTRICT),
    descripcion: text().notNull(),
    cantidad: numeric({ precision: 10, scale: 2 }).notNull(),
    precioUnitario: numeric({ precision: 14, scale: 2 }).notNull(),
    subtotal: subtotal(),
    garantiaMeses: smallint(),
    garantiaKm: integer(),
    registradoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('ot_items_presupuesto_item_id_key').on(t.presupuestoItemId),
    check('ot_items_cantidad_check', sql`${t.cantidad} > 0`),
    check('ot_items_precio_unitario_check', sql`${t.precioUnitario} >= 0`),
    check('ot_items_garantia_meses_check', sql`${t.garantiaMeses} > 0`),
    check('ot_items_garantia_km_check', sql`${t.garantiaKm} > 0`),
    check('ck_ot_item_repuesto', sql`${t.tipo} = 'REPUESTO' OR ${t.repuestoId} IS NULL`),
    index('ix_ot_items_ot').on(t.otId),
    index('ix_ot_items_subsistema').on(t.subsistemaId),
    index('ix_ot_items_repuesto').on(t.repuestoId),
    index('ix_ot_items_registrado_por').on(t.registradoPor),
  ],
);
