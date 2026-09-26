import { sql } from 'drizzle-orm';
import { boolean, check, integer, numeric, pgTable, smallint, text, unique } from 'drizzle-orm/pg-core';
import { actualizadoEn, creadoEn, idBigint, idSmall } from './columnas';

// Fila única: el CHECK sobre id la garantiza (docs/03 I12).
export const configuracionTaller = pgTable(
  'configuracion_taller',
  {
    id: smallint().primaryKey().default(1),
    nombreTaller: text().notNull(),
    telefonoContacto: text().notNull(),
    zonaHoraria: text().notNull().default('America/Argentina/Buenos_Aires'),
    granularidadTurnoMin: smallint().notNull().default(30),
    anticipacionMinimaMin: integer().notNull().default(120),
    horizonteAgendaDias: smallint().notNull().default(30),
    horasExpiracionPrereserva: smallint().notNull().default(24),
    diasValidezPresupuesto: smallint().notNull().default(7),
    tarifaHoraManoObra: numeric({ precision: 14, scale: 2 }).notNull(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    check('configuracion_taller_id_check', sql`${t.id} = 1`),
    check(
      'configuracion_taller_granularidad_turno_min_check',
      sql`${t.granularidadTurnoMin} IN (15, 30, 60)`,
    ),
    check('configuracion_taller_anticipacion_minima_min_check', sql`${t.anticipacionMinimaMin} >= 0`),
    check('configuracion_taller_horizonte_agenda_dias_check', sql`${t.horizonteAgendaDias} > 0`),
    check('configuracion_taller_horas_expiracion_prereserva_check', sql`${t.horasExpiracionPrereserva} > 0`),
    check('configuracion_taller_dias_validez_presupuesto_check', sql`${t.diasValidezPresupuesto} > 0`),
    check('configuracion_taller_tarifa_hora_mano_obra_check', sql`${t.tarifaHoraManoObra} >= 0`),
  ],
);

// Taxonomía que usan el agente IA, los renglones y los ítems.
export const subsistemas = pgTable(
  'subsistemas',
  {
    id: idSmall(),
    codigo: text().notNull(),
    nombre: text().notNull(),
    // Síntomas típicos; se inyecta en el prompt.
    descripcion: text().notNull(),
    // Duración del turno por defecto.
    duracionEstimadaMin: integer().notNull(),
    activo: boolean().notNull().default(true),
  },
  (t) => [
    unique('subsistemas_codigo_key').on(t.codigo),
    check('subsistemas_codigo_check', sql`${t.codigo} ~ '^[A-Z_]+$'`),
    check('subsistemas_duracion_estimada_min_check', sql`${t.duracionEstimadaMin} > 0`),
  ],
);

export const repuestos = pgTable(
  'repuestos',
  {
    id: idBigint(),
    codigo: text().notNull(),
    descripcion: text().notNull(),
    marca: text(),
    precioReferencia: numeric({ precision: 14, scale: 2 }).notNull(),
    activo: boolean().notNull().default(true),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('repuestos_codigo_key').on(t.codigo),
    check('repuestos_precio_referencia_check', sql`${t.precioReferencia} >= 0`),
  ],
);
