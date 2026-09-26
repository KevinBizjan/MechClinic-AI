import { sql } from 'drizzle-orm';
import { check, index, integer, jsonb, numeric, pgTable, smallint, text, unique } from 'drizzle-orm/pg-core';
import { subsistemas } from './catalogo';
import { clientes, vehiculos } from './clientes-vehiculos';
import { actualizadoEn, creadoEn, fkBigint, idBigint, RESTRICT } from './columnas';
import { autorMensaje, estadoConversacion, severidadTriaje, tipoConversacion } from './enums';

export const conversacionesIa = pgTable(
  'conversaciones_ia',
  {
    id: idBigint(),
    clienteId: fkBigint()
      .notNull()
      .references(() => clientes.id, RESTRICT),
    // TRIAJE (docs/04) o CONSULTA (requisitos/04).
    tipo: tipoConversacion().notNull().default('TRIAJE'),
    estado: estadoConversacion().notNull().default('ACTIVA'),
    // Borrador acumulado de la ficha (docs/04).
    ficha: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    modeloLlm: text().notNull(),
    promptVersion: text().notNull(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [index('ix_conversaciones_cliente').on(t.clienteId)],
);

export const mensajesIa = pgTable(
  'mensajes_ia',
  {
    id: idBigint(),
    conversacionId: fkBigint()
      .notNull()
      .references(() => conversacionesIa.id, RESTRICT),
    autor: autorMensaje().notNull(),
    contenido: text().notNull(),
    // JSON validado que devolvió el modelo (solo autor = AGENTE).
    salidaLlm: jsonb(),
    tokensEntrada: integer(),
    tokensSalida: integer(),
    latenciaMs: integer(),
    creadoEn: creadoEn(),
  },
  (t) => [
    check('mensajes_ia_contenido_check', sql`char_length(${t.contenido}) <= 4000`),
    index('ix_mensajes_conversacion').on(t.conversacionId, t.id),
  ],
);

// Informe preliminar para el mecánico; se persiste al concretar la pre-reserva.
export const triajes = pgTable(
  'triajes',
  {
    id: idBigint(),
    conversacionId: fkBigint()
      .notNull()
      .references(() => conversacionesIa.id, RESTRICT),
    vehiculoId: fkBigint()
      .notNull()
      .references(() => vehiculos.id, RESTRICT),
    subsistemaId: smallint()
      .notNull()
      .references(() => subsistemas.id, RESTRICT),
    severidad: severidadTriaje().notNull(),
    confianza: numeric({ precision: 3, scale: 2 }).notNull(),
    sintomas: jsonb().$type<unknown[]>().notNull(),
    senalesAlerta: text().array().notNull().default([]),
    resumenTecnico: text().notNull(),
    creadoEn: creadoEn(),
  },
  (t) => [
    unique('triajes_conversacion_id_key').on(t.conversacionId),
    check('triajes_confianza_check', sql`${t.confianza} BETWEEN 0 AND 1`),
    check(
      'triajes_sintomas_check',
      sql`jsonb_typeof(${t.sintomas}) = 'array' AND jsonb_array_length(${t.sintomas}) > 0`,
    ),
    index('ix_triajes_vehiculo').on(t.vehiculoId),
    index('ix_triajes_subsistema').on(t.subsistemaId),
  ],
);
