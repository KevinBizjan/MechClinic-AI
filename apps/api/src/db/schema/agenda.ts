import { sql } from 'drizzle-orm';
import { boolean, check, index, pgTable, smallint, text, time, unique } from 'drizzle-orm/pg-core';
import { actualizadoEn, creadoEn, fkBigint, idBigint, idSmall, RESTRICT } from './columnas';
import { tstzrange } from './custom-types';
import { tipoPuesto } from './enums';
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
    check(
      'ck_bloqueo_rango',
      sql`NOT isempty(${t.rango}) AND NOT lower_inf(${t.rango}) AND NOT upper_inf(${t.rango}) AND lower_inc(${t.rango}) AND NOT upper_inc(${t.rango})`,
    ),
    index('ix_bloqueos_rango').using('gist', t.rango),
    index('ix_bloqueos_puesto').on(t.puestoId),
    index('ix_bloqueos_creado_por').on(t.creadoPor),
  ],
);
