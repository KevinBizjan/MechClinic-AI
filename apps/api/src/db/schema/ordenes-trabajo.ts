import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  numeric,
  pgTable,
  smallint,
  text,
  unique,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { turnos } from './agenda';
import { clientes, vehiculos } from './clientes-vehiculos';
import { actualizadoEn, creadoEn, fkBigint, idBigint, instante, RESTRICT } from './columnas';
import { estadoOt } from './enums';
import { empleados, usuarios } from './usuarios';

// Estados en los que la OT sigue abierta (excluye ENTREGADO y CANCELADA).
const abierta = (estado: AnyPgColumn) =>
  sql`${estado} IN ('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO')`;

export const ordenesTrabajo = pgTable(
  'ordenes_trabajo',
  {
    // Se muestra como "OT-000123".
    id: idBigint(),
    vehiculoId: fkBigint()
      .notNull()
      .references(() => vehiculos.id, RESTRICT),
    // Responsable al ingreso (snapshot).
    clienteId: fkBigint()
      .notNull()
      .references(() => clientes.id, RESTRICT),
    // NULL: ingreso sin turno.
    turnoId: fkBigint().references(() => turnos.id, RESTRICT),
    // Puede asignarse después del ingreso.
    mecanicoId: fkBigint().references(() => empleados.id, RESTRICT),
    estado: estadoOt().notNull().default('PENDIENTE'),
    kmIngreso: integer().notNull(),
    // Lo que reporta el cliente en recepción.
    motivoIngreso: text().notNull(),
    diagnostico: text(),
    observaciones: text(),
    ingresadoEn: instante().notNull().defaultNow(),
    finalizadoEn: instante(),
    entregadoEn: instante(),
    creadoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('ordenes_trabajo_turno_id_key').on(t.turnoId),
    check('ordenes_trabajo_km_ingreso_check', sql`${t.kmIngreso} >= 0`),
    check(
      'ck_ot_finalizada',
      sql`${t.estado} NOT IN ('FINALIZADO', 'ENTREGADO') OR ${t.finalizadoEn} IS NOT NULL`,
    ),
    check('ck_ot_entregada', sql`${t.estado} <> 'ENTREGADO' OR ${t.entregadoEn} IS NOT NULL`),
    check(
      'ck_ot_cronologia',
      sql`(${t.finalizadoEn} IS NULL OR ${t.finalizadoEn} >= ${t.ingresadoEn}) AND (${t.entregadoEn} IS NULL OR ${t.finalizadoEn} IS NULL OR ${t.entregadoEn} >= ${t.finalizadoEn})`,
    ),
    // Un vehículo no puede tener dos ingresos abiertos a la vez.
    uniqueIndex('ux_ot_vehiculo_abierta').on(t.vehiculoId).where(abierta(t.estado)),
    // Historial clínico.
    index('ix_ot_vehiculo_fecha').on(t.vehiculoId, t.ingresadoEn.desc().nullsFirst()),
    index('ix_ot_cliente').on(t.clienteId),
    index('ix_ot_mecanico').on(t.mecanicoId),
    index('ix_ot_creado_por').on(t.creadoPor),
    // Tablero del taller.
    index('ix_ot_estado').on(t.estado).where(abierta(t.estado)),
  ],
);

export const otHistorialEstados = pgTable(
  'ot_historial_estados',
  {
    id: idBigint(),
    otId: fkBigint()
      .notNull()
      .references(() => ordenesTrabajo.id, RESTRICT),
    // NULL en la creación.
    estadoAnterior: estadoOt(),
    estadoNuevo: estadoOt().notNull(),
    usuarioId: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    nota: text(),
    creadoEn: creadoEn(),
  },
  (t) => [
    index('ix_ot_historial_ot').on(t.otId, t.creadoEn),
    index('ix_ot_historial_usuario').on(t.usuarioId),
  ],
);

// Estado del motor al ingreso (ADR-020): una fila opcional por OT, informativa.
export const otInspeccionesIngreso = pgTable(
  'ot_inspecciones_ingreso',
  {
    id: idBigint(),
    otId: fkBigint()
      .notNull()
      .references(() => ordenesTrabajo.id, RESTRICT),
    temperaturaRefrigeranteC: smallint().notNull(),
    presionAceiteBar: numeric({ precision: 3, scale: 1 }).notNull(),
    voltajeBateriaV: numeric({ precision: 3, scale: 1 }).notNull(),
    // Vacío: el escáner no informó fallas.
    codigosObd: text().array().notNull().default([]),
    registradoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('ot_inspecciones_ingreso_ot_id_key').on(t.otId),
    check(
      'ot_inspecciones_ingreso_temperatura_refrigerante_c_check',
      sql`${t.temperaturaRefrigeranteC} BETWEEN -40 AND 150`,
    ),
    check('ot_inspecciones_ingreso_presion_aceite_bar_check', sql`${t.presionAceiteBar} BETWEEN 0 AND 10`),
    check('ot_inspecciones_ingreso_voltaje_bateria_v_check', sql`${t.voltajeBateriaV} BETWEEN 0 AND 30`),
    // Se valida sobre la forma textual '{P0810,P0300}': deja sin efecto elementos vacíos, nulos o con espacios.
    check(
      'ck_inspeccion_codigos_obd',
      sql`cardinality(${t.codigosObd}) <= 20 AND ${t.codigosObd}::text ~ '^[{]([PCBU][0-3][0-9A-F]{3}(,[PCBU][0-3][0-9A-F]{3})*)?[}]$'`,
    ),
    index('ix_ot_inspecciones_registrado_por').on(t.registradoPor),
  ],
);
