import { sql } from 'drizzle-orm';
import {
  check,
  date,
  index,
  numeric,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { repuestos, subsistemas } from './catalogo';
import {
  actualizadoEn,
  CASCADE,
  creadoEn,
  fkBigint,
  idBigint,
  instante,
  RESTRICT,
  subtotal,
} from './columnas';
import { criticidad, decisionRenglon, estadoPresupuesto, tipoItem } from './enums';
import { ordenesTrabajo } from './ordenes-trabajo';
import { empleados, usuarios } from './usuarios';

export const presupuestos = pgTable(
  'presupuestos',
  {
    // Se muestra como "P-000045".
    id: idBigint(),
    otId: fkBigint()
      .notNull()
      .references(() => ordenesTrabajo.id, RESTRICT),
    mecanicoId: fkBigint()
      .notNull()
      .references(() => empleados.id, RESTRICT),
    estado: estadoPresupuesto().notNull().default('BORRADOR'),
    observaciones: text(),
    emitidoEn: instante(),
    validoHasta: date({ mode: 'string' }),
    respondidoEn: instante(),
    // El cliente, o el admin si aprobó por teléfono.
    respondidoPor: fkBigint().references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check(
      'ck_presupuesto_emitido',
      sql`${t.estado} = 'BORRADOR' OR ${t.estado} = 'ANULADO' OR (${t.emitidoEn} IS NOT NULL AND ${t.validoHasta} IS NOT NULL)`,
    ),
    check(
      'ck_presupuesto_respondido',
      sql`${t.estado} NOT IN ('APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO') OR (${t.respondidoEn} IS NOT NULL AND ${t.respondidoPor} IS NOT NULL)`,
    ),
    // Como máximo un presupuesto en curso (borrador o esperando respuesta) por OT.
    uniqueIndex('ux_presupuesto_en_curso').on(t.otId).where(sql`${t.estado} IN ('BORRADOR', 'EMITIDO')`),
    index('ix_presupuestos_ot').on(t.otId),
    index('ix_presupuestos_mecanico').on(t.mecanicoId),
    index('ix_presupuestos_respondido_por').on(t.respondidoPor),
    index('ix_presupuestos_vence').on(t.validoHasta).where(sql`${t.estado} = 'EMITIDO'`),
  ],
);

// Renglones e ítems son composiciones puras del presupuesto: se borran con él (CASCADE, docs/03 §1).
export const presupuestoRenglones = pgTable(
  'presupuesto_renglones',
  {
    id: idBigint(),
    presupuestoId: fkBigint()
      .notNull()
      .references(() => presupuestos.id, CASCADE),
    orden: smallint().notNull(),
    // Ej.: "Reemplazo de pastillas y discos delanteros".
    descripcion: text().notNull(),
    subsistemaId: smallint()
      .notNull()
      .references(() => subsistemas.id, RESTRICT),
    // Semáforo: la asigna el mecánico.
    criticidad: criticidad().notNull(),
    decision: decisionRenglon().notNull().default('PENDIENTE'),
  },
  (t) => [
    unique('uq_renglon_orden').on(t.presupuestoId, t.orden),
    index('ix_renglones_subsistema').on(t.subsistemaId),
  ],
);

export const presupuestoItems = pgTable(
  'presupuesto_items',
  {
    id: idBigint(),
    renglonId: fkBigint()
      .notNull()
      .references(() => presupuestoRenglones.id, CASCADE),
    tipo: tipoItem().notNull(),
    // Opcional: repuesto de catálogo.
    repuestoId: fkBigint().references(() => repuestos.id, RESTRICT),
    // Snapshot.
    descripcion: text().notNull(),
    // Unidades u horas.
    cantidad: numeric({ precision: 10, scale: 2 }).notNull(),
    // Snapshot.
    precioUnitario: numeric({ precision: 14, scale: 2 }).notNull(),
    subtotal: subtotal(),
  },
  (t) => [
    check('presupuesto_items_cantidad_check', sql`${t.cantidad} > 0`),
    check('presupuesto_items_precio_unitario_check', sql`${t.precioUnitario} >= 0`),
    check('ck_item_repuesto', sql`${t.tipo} = 'REPUESTO' OR ${t.repuestoId} IS NULL`),
    index('ix_presupuesto_items_renglon').on(t.renglonId),
    index('ix_presupuesto_items_repuesto').on(t.repuestoId),
  ],
);
