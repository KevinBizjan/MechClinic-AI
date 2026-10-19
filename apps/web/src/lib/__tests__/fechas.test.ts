import { describe, expect, it } from 'vitest';
import {
  diaDeLaSemana,
  esDiaCalendario,
  formatearDiaConFecha,
  formatearDiaCorto,
  formatearDiaDeLaSemana,
  formatearDiaYHora,
  formatearDuracion,
  formatearFecha,
  formatearTiempoRelativo,
  formatearTramoDeBloqueo,
  formatearUltimoAcceso,
  formatearVencimiento,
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

describe('días de la semana', () => {
  it('numera de 1 (lunes) a 7 (domingo)', () => {
    expect(diaDeLaSemana('2030-01-07')).toBe(1);
    expect(diaDeLaSemana('2030-01-12')).toBe(6);
    expect(diaDeLaSemana('2030-01-13')).toBe(7);
  });

  it('muestra el día de la semana abreviado y el número, sin punto', () => {
    expect(formatearDiaDeLaSemana('2030-01-07')).toBe('lun 7');
    expect(formatearDiaDeLaSemana('2030-01-31')).toBe('jue 31');
  });

  it('reconoce un día calendario real y rechaza lo demás', () => {
    expect(esDiaCalendario('2030-01-07')).toBe(true);
    expect(esDiaCalendario('2028-02-29')).toBe(true);
    expect(esDiaCalendario('2030-02-30')).toBe(false);
    expect(esDiaCalendario('2030-1-7')).toBe(false);
    expect(esDiaCalendario('mañana')).toBe(false);
  });
});

describe('formatearVencimiento', () => {
  const ahora = new Date('2030-01-07T12:00:00Z');
  const en = (minutos: number) => new Date(ahora.getTime() + minutos * 60_000).toISOString();

  it('dice los minutos, las horas con sus minutos y los días con sus horas', () => {
    expect(formatearVencimiento(en(42), ahora)).toBe('Vence en 42 min');
    expect(formatearVencimiento(en(190), ahora)).toBe('Vence en 3 h 10 min');
    expect(formatearVencimiento(en(180), ahora)).toBe('Vence en 3 h');
    expect(formatearVencimiento(en(26 * 60), ahora)).toBe('Vence en 1 d 2 h');
    expect(formatearVencimiento(en(48 * 60), ahora)).toBe('Vence en 2 d');
  });

  it('una pre-reserva que ya pasó, o que vence dentro de menos de un minuto, ya venció', () => {
    expect(formatearVencimiento(en(0), ahora)).toBe('Venció');
    expect(formatearVencimiento(en(-5), ahora)).toBe('Venció');
    expect(formatearVencimiento(new Date(ahora.getTime() + 30_000).toISOString(), ahora)).toBe('Venció');
  });
});

describe('formatos de la lista de turnos y de avisos', () => {
  it('formatea la fecha completa y la fecha corta con el día de la semana', () => {
    expect(formatearFecha('2026-09-15T15:00:00Z')).toBe('15/09/2026');
    expect(formatearDiaConFecha('2030-09-18')).toBe('Mié 18/09');
    expect(formatearDiaConFecha('2030-01-07')).toBe('Lun 07/01');
  });

  it('dice la duración en horas y minutos', () => {
    expect(formatearDuracion(120)).toBe('2 h');
    expect(formatearDuracion(90)).toBe('1 h 30 min');
    expect(formatearDuracion(45)).toBe('45 min');
  });

  it('el tiempo relativo pasa de minutos a horas, a "ayer" y a la fecha', () => {
    // 26/09/2026 10:00 en Buenos Aires.
    const ahora = new Date('2026-09-26T13:00:00Z');
    const hace = (minutos: number) => new Date(ahora.getTime() - minutos * 60_000).toISOString();

    expect(formatearTiempoRelativo(hace(0), ahora)).toBe('ahora');
    expect(formatearTiempoRelativo(hace(5), ahora)).toBe('hace 5 min');
    expect(formatearTiempoRelativo(hace(60), ahora)).toBe('hace 1 h');
    expect(formatearTiempoRelativo(hace(179), ahora)).toBe('hace 2 h');
    // Ayer a las 23:00 locales: pasaron 11 h, pero es de otro día.
    expect(formatearTiempoRelativo('2026-09-26T02:00:00Z', ahora)).toBe('ayer');
    expect(formatearTiempoRelativo('2026-09-20T15:00:00Z', ahora)).toBe('20/09/2026');
  });
});
