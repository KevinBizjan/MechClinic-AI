import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, smallint, text, time, unique } from 'drizzle-orm/pg-core';
import { triajes } from './asistente-ia';
import { subsistemas } from './catalogo';
import { clientes, vehiculos } from './clientes-vehiculos';
import { actualizadoEn, creadoEn, fkBigint, idBigint, idSmall, instante, RESTRICT } from './columnas';
import { rangoAcotado, tstzrange } from './custom-types';
import { estadoTurno, origenTurno, tipoPuesto } from './enums';
import { usuarios } from './usuarios';

export const puestosTrabajo = pgTable(
  'puestos_trabajo',
  {
    id: idSmall(),
    // 'E1', 'BOX2'.
    codigo: text().notNull(),
    nombre: text().notNull(),
    tipo: tipoPuesto().notNull(),
    // Orden de asignación y de visualización.
    orden: smallint().notNull().default(0),
    activo: boolean().notNull().default(true),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [unique('puestos_trabajo_codigo_key').on(t.codigo)],
);

// Franjas semanales en hora local; un turno cortado son dos filas del mismo día.
export const horariosHabiles = pgTable(
  'horarios_habiles',
  {
    id: idSmall(),
    // ISO-8601: 1 = lunes.
    diaSemana: smallint().notNull(),
    horaDesde: time().notNull(),
    horaHasta: time().notNull(),
  },
  (t) => [
    check('horarios_habiles_dia_semana_check', sql`${t.diaSemana} BETWEEN 1 AND 7`),
    check('ck_horario_rango', sql`${t.horaHasta} > ${t.horaDesde}`),
    unique('uq_horario').on(t.diaSemana, t.horaDesde),
  ],
);

// Feriados, mantenimiento de un elevador o ausencias que inhabilitan un puesto.
export const bloqueosAgenda = pgTable(
  'bloqueos_agenda',
  {
    id: idBigint(),
    // NULL = todo el taller.
    puestoId: smallint().references(() => puestosTrabajo.id, RESTRICT),
    rango: tstzrange().notNull(),
    motivo: text().notNull(),
    creadoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
  },
  (t) => [
    check('ck_bloqueo_rango', rangoAcotado(t.rango)),
    index('ix_bloqueos_rango').using('gist', t.rango),
    index('ix_bloqueos_puesto').on(t.puestoId),
    index('ix_bloqueos_creado_por').on(t.creadoPor),
  ],
);

// El EXCLUDE parcial ex_turno_sin_superposicion (RF4) va en la migración custom.
export const turnos = pgTable(
  'turnos',
  {
    id: idBigint(),
    clienteId: fkBigint()
      .notNull()
      .references(() => clientes.id, RESTRICT),
    vehiculoId: fkBigint()
      .notNull()
      .references(() => vehiculos.id, RESTRICT),
    puestoId: smallint()
      .notNull()
      .references(() => puestosTrabajo.id, RESTRICT),
    subsistemaId: smallint().references(() => subsistemas.id, RESTRICT),
    // NULL: turno cargado en mostrador.
    triajeId: fkBigint().references(() => triajes.id, RESTRICT),
    rango: tstzrange().notNull(),
    estado: estadoTurno().notNull(),
    origen: origenTurno().notNull(),
    motivo: text(),
    // Obligatorio solo en PRE_RESERVADO.
    expiraEn: instante(),
    creadoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('turnos_triaje_id_key').on(t.triajeId),
    check('ck_turno_rango', rangoAcotado(t.rango)),
    check('ck_turno_expiracion', sql`${t.estado} <> 'PRE_RESERVADO' OR ${t.expiraEn} IS NOT NULL`),
    check('ck_turno_origen_ia', sql`${t.origen} <> 'AGENTE_IA' OR ${t.triajeId} IS NOT NULL`),
    index('ix_turnos_rango').using('gist', t.rango),
    index('ix_turnos_cliente').on(t.clienteId),
    index('ix_turnos_vehiculo').on(t.vehiculoId),
    index('ix_turnos_subsistema').on(t.subsistemaId),
    index('ix_turnos_creado_por').on(t.creadoPor),
    index('ix_turnos_prereserva_vence').on(t.expiraEn).where(sql`${t.estado} = 'PRE_RESERVADO'`),
  ],
);
