import { describe, expect, it } from 'vitest';
import { parsearRango, serializarRango } from '../custom-types';

describe('serializarRango', () => {
  it('produce un rango semiabierto en UTC', () => {
    const rango = { inicio: new Date('2026-09-26T12:00:00Z'), fin: new Date('2026-09-26T13:30:00Z') };
    expect(serializarRango(rango)).toBe('[2026-09-26T12:00:00.000Z,2026-09-26T13:30:00.000Z)');
  });
});

describe('parsearRango', () => {
  it('interpreta la salida de Postgres con offset horario', () => {
    const { inicio, fin } = parsearRango('["2026-09-26 09:00:00-03","2026-09-26 10:30:00-03")');
    expect(inicio.toISOString()).toBe('2026-09-26T12:00:00.000Z');
    expect(fin.toISOString()).toBe('2026-09-26T13:30:00.000Z');
  });

  it('acepta UTC, offsets con minutos y fracciones de segundo', () => {
    const { inicio, fin } = parsearRango('["2026-09-26 12:00:00.250+00","2026-09-26 18:30:00+05:30")');
    expect(inicio.toISOString()).toBe('2026-09-26T12:00:00.250Z');
    expect(fin.toISOString()).toBe('2026-09-26T13:00:00.000Z');
  });

  it('es la inversa de serializarRango', () => {
    const rango = { inicio: new Date('2026-01-05T08:00:00Z'), fin: new Date('2026-01-05T09:00:00Z') };
    const texto = serializarRango(rango).replaceAll('T', ' ').replaceAll('Z', '+00').replaceAll('.000', '');
    expect(parsearRango(texto)).toEqual(rango);
  });

  it('rechaza un texto que no es un rango de instantes', () => {
    expect(() => parsearRango('empty')).toThrow('Rango inválido');
  });
});
