import { describe, expect, it } from 'vitest';
import {
  formatearDiaCorto,
  formatearDiaYHora,
  formatearTramoDeBloqueo,
  formatearUltimoAcceso,
  instanteDelTaller,
  partesEnElTaller,
  sumarDiasAlDia,
} from '../fechas';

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

describe('instanteDelTaller', () => {
  it('Buenos Aires es UTC−3: las 08:00 locales son las 11:00 UTC', () => {
    expect(instanteDelTaller('2030-01-08', '08:00')).toBe('2030-01-08T11:00:00.000Z');
  });

  it('la medianoche local es 03:00 UTC y las 23:59 cruzan el día en UTC', () => {
    expect(instanteDelTaller('2030-01-08', '00:00')).toBe('2030-01-08T03:00:00.000Z');
    expect(instanteDelTaller('2030-01-08', '23:59')).toBe('2030-01-09T02:59:00.000Z');
  });

  it('es la inversa de partesEnElTaller', () => {
    const iso = instanteDelTaller('2030-03-15', '17:45');
    expect(partesEnElTaller(iso)).toEqual({ dia: '2030-03-15', hora: '17:45' });
  });
});

describe('partesEnElTaller', () => {
  it('lleva el instante a la hora de pared del taller, también cuando en UTC ya es otro día', () => {
    expect(partesEnElTaller('2030-01-09T02:30:00Z')).toEqual({ dia: '2030-01-08', hora: '23:30' });
    expect(partesEnElTaller('2030-01-09T03:00:00Z')).toEqual({ dia: '2030-01-09', hora: '00:00' });
  });
});

describe('sumarDiasAlDia', () => {
  it('cruza meses, años y el 29 de febrero', () => {
    expect(sumarDiasAlDia('2030-01-31', 1)).toBe('2030-02-01');
    expect(sumarDiasAlDia('2030-12-31', 1)).toBe('2031-01-01');
    expect(sumarDiasAlDia('2028-02-28', 1)).toBe('2028-02-29');
    expect(sumarDiasAlDia('2030-03-01', -1)).toBe('2030-02-28');
  });
});

describe('formatearTramoDeBloqueo', () => {
  const tramo = (dia: string, desde: string, diaFin: string, hasta: string) =>
    formatearTramoDeBloqueo(instanteDelTaller(dia, desde), instanteDelTaller(diaFin, hasta));

  it('una parte del día: "17/09 08:00 a 10:00"', () => {
    expect(tramo('2030-09-17', '08:00', '2030-09-17', '10:00')).toBe('17/09 08:00 a 10:00');
  });

  it('un día entero: "12/10 todo el día"', () => {
    expect(tramo('2030-10-12', '00:00', '2030-10-13', '00:00')).toBe('12/10 todo el día');
  });

  it('varios días enteros: "12/10 al 14/10 todo el día"', () => {
    expect(tramo('2030-10-12', '00:00', '2030-10-15', '00:00')).toBe('12/10 al 14/10 todo el día');
  });

  it('de un día a otro con horas: "17/09 18:00 a 18/09 10:00"', () => {
    expect(tramo('2030-09-17', '18:00', '2030-09-18', '10:00')).toBe('17/09 18:00 a 18/09 10:00');
  });

  it('un día entero que cruza el fin de mes', () => {
    expect(tramo('2030-01-31', '00:00', '2030-02-01', '00:00')).toBe('31/01 todo el día');
  });
});

describe('formatearDiaYHora y formatearDiaCorto', () => {
  it('"jue 14:00" en la hora del taller', () => {
    // 17:00 UTC del jueves 17/01/2030 son las 14:00 en Buenos Aires.
    expect(formatearDiaYHora('2030-01-17T17:00:00Z')).toBe('jue 14:00');
  });

  it('día y mes con dos dígitos', () => {
    expect(formatearDiaCorto('2030-09-07')).toBe('07/09');
  });
});
