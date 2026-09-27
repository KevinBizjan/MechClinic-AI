import { describe, expect, it } from 'vitest';
import { formatearUltimoAcceso } from '../fechas';

// 26/09/2026 10:00 en Buenos Aires (UTC-3).
const AHORA = new Date('2026-09-26T13:00:00Z');

describe('formatearUltimoAcceso', () => {
  it('hoy y ayer en la hora del taller, y la fecha si es anterior', () => {
    expect(formatearUltimoAcceso('2026-09-26T11:12:00Z', AHORA)).toBe('Hoy 08:12');
    expect(formatearUltimoAcceso('2026-09-25T20:55:00Z', AHORA)).toBe('Ayer 17:55');
    expect(formatearUltimoAcceso('2026-08-14T15:00:00Z', AHORA)).toBe('14/08/2026');
  });

  it('usa el día del taller y no el de UTC', () => {
    // 01:30 UTC del 26 son las 22:30 del 25 en Buenos Aires: fue ayer.
    expect(formatearUltimoAcceso('2026-09-26T01:30:00Z', AHORA)).toBe('Ayer 22:30');
  });

  it('sin ingresos dice "Nunca"', () => {
    expect(formatearUltimoAcceso(null, AHORA)).toBe('Nunca');
  });
});
