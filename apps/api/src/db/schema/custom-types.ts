import { customType } from 'drizzle-orm/pg-core';

export const citext = customType<{ data: string }>({
  dataType: () => 'citext',
});

export interface Rango {
  inicio: Date;
  fin: Date;
}

/** Rango semiabierto [inicio, fin), el que exigen los CHECK de docs/03 §3. */
export function serializarRango({ inicio, fin }: Rango): string {
  return `[${inicio.toISOString()},${fin.toISOString()})`;
}

// Postgres devuelve `["2026-09-26 09:00:00-03","2026-09-26 10:00:00-03")`: se lleva a ISO antes de crear el Date.
const LIMITE = /"?(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)([+-]\d{2})(?::?(\d{2}))?"?/g;

export function parsearRango(texto: string): Rango {
  const [inicio, fin] = [...texto.matchAll(LIMITE)].map(([, fecha, hora, hh, mm]) => {
    return new Date(`${fecha}T${hora}${hh}:${mm ?? '00'}`);
  });
  if (!inicio || !fin) throw new Error(`Rango inválido: ${texto}`);
  return { inicio, fin };
}

export const tstzrange = customType<{ data: Rango; driverData: string }>({
  dataType: () => 'tstzrange',
  toDriver: serializarRango,
  fromDriver: parsearRango,
});
