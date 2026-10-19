import { sql } from 'drizzle-orm';
import { type AnyPgColumn, customType } from 'drizzle-orm/pg-core';
import { parsearRango, type Rango, serializarRango } from '../../shared/time';

export const citext = customType<{ data: string }>({
  dataType: () => 'citext',
});

export const tstzrange = customType<{ data: Rango; driverData: string }>({
  dataType: () => 'tstzrange',
  toDriver: serializarRango,
  fromDriver: parsearRango,
});

/** CHECK de los rangos de agenda: no vacío, acotado y semiabierto [) (turnos y bloqueos). */
export const rangoAcotado = (rango: AnyPgColumn) =>
  sql`NOT isempty(${rango}) AND NOT lower_inf(${rango}) AND NOT upper_inf(${rango}) AND lower_inc(${rango}) AND NOT upper_inc(${rango})`;
