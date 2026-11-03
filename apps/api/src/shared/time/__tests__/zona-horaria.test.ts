import { describe, expect, it } from 'vitest';
import {
  diaIsoDeSemana,
  diasEntre,
  diferenciaEnDias,
  fechaLocalDe,
  finDelDia,
  inicioDelDia,
  instanteLocal,
  rangoLocal,
  redondearInstanteArriba,
  redondearMinutosArriba,
  sumarDias,
  sumarMeses,
} from '../zona-horaria';

const BA = 'America/Argentina/Buenos_Aires';
// Con horario de verano, para comprobar que el cálculo no asume 24 h por día.
const NY = 'America/New_York';

const iso = (fecha: Date) => fecha.toISOString();

describe('instanteLocal', () => {
  it('lleva fecha y hora de pared del taller a UTC (Buenos Aires es UTC−3)', () => {
    expect(iso(instanteLocal('2026-09-26', '09:00', BA))).toBe('2026-09-26T12:00:00.000Z');
  });

  it('acepta el formato HH:MM:SS que devuelve una columna time', () => {
    expect(iso(instanteLocal('2026-09-26', '08:00:00', BA))).toBe('2026-09-26T11:00:00.000Z');
    expect(iso(instanteLocal('2026-09-26', '17:45:30', BA))).toBe('2026-09-26T20:45:30.000Z');
  });

  it('cruza el día en UTC cuando la hora local es de noche', () => {
    expect(iso(instanteLocal('2026-09-26', '23:59:59', BA))).toBe('2026-09-27T02:59:59.000Z');
    expect(iso(instanteLocal('2026-09-26', '21:00', BA))).toBe('2026-09-27T00:00:00.000Z');
  });

  it('la medianoche local es 03:00 UTC y 24:00 es la medianoche del día siguiente', () => {
    expect(iso(instanteLocal('2026-09-26', '00:00', BA))).toBe('2026-09-26T03:00:00.000Z');
    expect(iso(instanteLocal('2026-09-26', '24:00', BA))).toBe('2026-09-27T03:00:00.000Z');
    expect(iso(instanteLocal('2026-12-31', '24:00:00', BA))).toBe('2027-01-01T03:00:00.000Z');
  });

  it('respeta la zona dada: la misma hora de pared es otro instante en otra zona', () => {
    expect(iso(instanteLocal('2026-01-15', '09:00', NY))).toBe('2026-01-15T14:00:00.000Z');
    expect(iso(instanteLocal('2026-07-15', '09:00', NY))).toBe('2026-07-15T13:00:00.000Z');
  });

  it('acepta el 29 de febrero sólo en año bisiesto', () => {
    expect(iso(instanteLocal('2028-02-29', '12:00', BA))).toBe('2028-02-29T15:00:00.000Z');
    expect(() => instanteLocal('2026-02-29', '12:00', BA)).toThrow('Fecha local inválida');
  });

  it.each(['2026-02-30', '2026-13-01', '2026-00-10', '2026-09-31', '2026-9-1', '26-09-26', '', 'hoy'])(
    'rechaza la fecha %j',
    (fecha) => {
      expect(() => instanteLocal(fecha, '09:00', BA)).toThrow('Fecha local inválida');
    },
  );

  it.each(['25:00', '24:30', '12:60', '9:00', '09:00:60', '09', '', 'mediodía'])(
    'rechaza la hora %j',
    (hora) => {
      expect(() => instanteLocal('2026-09-26', hora, BA)).toThrow('Hora local inválida');
    },
  );
});

describe('rangoLocal', () => {
  it('convierte una franja hábil a un intervalo UTC', () => {
    const { inicio, fin } = rangoLocal('2026-09-26', '08:00:00', '12:00:00', BA);
    expect(iso(inicio)).toBe('2026-09-26T11:00:00.000Z');
    expect(iso(fin)).toBe('2026-09-26T15:00:00.000Z');
  });

  it('una franja que llega a 24:00 termina en la medianoche siguiente', () => {
    expect(iso(rangoLocal('2026-09-26', '22:00', '24:00', BA).fin)).toBe('2026-09-27T03:00:00.000Z');
  });
});

describe('inicioDelDia y finDelDia', () => {
  it('el día local es [00:00, 00:00 siguiente) y empieza 03:00 UTC en Buenos Aires', () => {
    expect(iso(inicioDelDia('2026-09-26', BA))).toBe('2026-09-26T03:00:00.000Z');
    expect(iso(finDelDia('2026-09-26', BA))).toBe('2026-09-27T03:00:00.000Z');
  });

  it('días consecutivos no dejan hueco ni se pisan', () => {
    expect(iso(finDelDia('2026-12-31', BA))).toBe(iso(inicioDelDia('2027-01-01', BA)));
    expect(iso(finDelDia('2028-02-28', BA))).toBe(iso(inicioDelDia('2028-02-29', BA)));
    expect(iso(finDelDia('2028-02-29', BA))).toBe(iso(inicioDelDia('2028-03-01', BA)));
  });

  it('un día con cambio de hora dura 23 o 25 horas', () => {
    const horas = (fecha: string) =>
      (finDelDia(fecha, NY).getTime() - inicioDelDia(fecha, NY).getTime()) / 3_600_000;
    expect(horas('2026-03-08')).toBe(23);
    expect(horas('2026-11-01')).toBe(25);
    expect(horas('2026-06-15')).toBe(24);
  });
});

describe('fechaLocalDe', () => {
  it('el último milisegundo antes de la medianoche local sigue siendo el día anterior', () => {
    expect(fechaLocalDe(new Date('2026-09-27T02:59:59.999Z'), BA)).toBe('2026-09-26');
    expect(fechaLocalDe(new Date('2026-09-27T03:00:00.000Z'), BA)).toBe('2026-09-27');
  });

  it('puede diferir de la fecha UTC del mismo instante', () => {
    const instante = new Date('2026-09-26T01:30:00Z');
    expect(instante.toISOString().slice(0, 10)).toBe('2026-09-26');
    expect(fechaLocalDe(instante, BA)).toBe('2026-09-25');
  });

  it('cruza el fin de año y el 29 de febrero', () => {
    expect(fechaLocalDe(new Date('2027-01-01T02:59:59Z'), BA)).toBe('2026-12-31');
    expect(fechaLocalDe(new Date('2028-02-29T12:00:00Z'), BA)).toBe('2028-02-29');
  });

  it('es la inversa de inicioDelDia', () => {
    expect(fechaLocalDe(inicioDelDia('2026-09-26', BA), BA)).toBe('2026-09-26');
    expect(fechaLocalDe(inicioDelDia('2026-03-08', NY), NY)).toBe('2026-03-08');
  });
});

describe('diaIsoDeSemana', () => {
  it('1 es lunes y 7 es domingo (ISO-8601, como horarios_habiles.dia_semana)', () => {
    expect(diaIsoDeSemana('2026-09-28')).toBe(1);
    expect(diaIsoDeSemana('2026-09-26')).toBe(6);
    expect(diaIsoDeSemana('2026-09-27')).toBe(7);
  });

  it('recorre la semana completa y vuelve a empezar', () => {
    const semana = diasEntre('2026-09-28', '2026-10-04').map(diaIsoDeSemana);
    expect(semana).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(diaIsoDeSemana('2026-10-05')).toBe(1);
  });
});

describe('sumarDias', () => {
  it('cruza meses, años y el 29 de febrero', () => {
    expect(sumarDias('2026-09-30', 1)).toBe('2026-10-01');
    expect(sumarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(sumarDias('2028-02-28', 1)).toBe('2028-02-29');
    expect(sumarDias('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('resta con un n negativo y con 0 devuelve la misma fecha', () => {
    expect(sumarDias('2027-01-01', -1)).toBe('2026-12-31');
    expect(sumarDias('2026-09-26', 0)).toBe('2026-09-26');
  });
});

describe('diasEntre', () => {
  it('incluye ambos extremos', () => {
    expect(diasEntre('2026-09-26', '2026-09-28')).toEqual(['2026-09-26', '2026-09-27', '2026-09-28']);
  });

  it('un solo día es una lista de uno', () => {
    expect(diasEntre('2026-09-26', '2026-09-26')).toEqual(['2026-09-26']);
  });

  it('cruza el fin de año y el 29 de febrero', () => {
    expect(diasEntre('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(diasEntre('2028-02-28', '2028-03-01')).toEqual(['2028-02-28', '2028-02-29', '2028-03-01']);
  });

  it('con hasta anterior a desde no hay días', () => {
    expect(diasEntre('2026-09-27', '2026-09-26')).toEqual([]);
  });
});

describe('redondearMinutosArriba', () => {
  it.each([
    [45, 30, 60],
    [60, 30, 60],
    [61, 30, 90],
    [1, 15, 15],
    [0, 30, 0],
    [91, 60, 120],
    [180, 60, 180],
  ])('%i min con granularidad %i → %i', (minutos, granularidad, esperado) => {
    expect(redondearMinutosArriba(minutos, granularidad)).toBe(esperado);
  });
});

describe('redondearInstanteArriba', () => {
  const local = (fecha: string, hora: string) => instanteLocal(fecha, hora, BA);

  it('sube a la próxima marca de la grilla del reloj local', () => {
    expect(iso(redondearInstanteArriba(local('2026-09-26', '09:10'), 30, BA))).toBe(
      iso(local('2026-09-26', '09:30')),
    );
    expect(iso(redondearInstanteArriba(local('2026-09-26', '09:31'), 30, BA))).toBe(
      iso(local('2026-09-26', '10:00')),
    );
    expect(iso(redondearInstanteArriba(local('2026-09-26', '09:01'), 15, BA))).toBe(
      iso(local('2026-09-26', '09:15')),
    );
    expect(iso(redondearInstanteArriba(local('2026-09-26', '09:01'), 60, BA))).toBe(
      iso(local('2026-09-26', '10:00')),
    );
  });

  it('un instante ya alineado se devuelve igual', () => {
    const alineado = local('2026-09-26', '09:30');
    expect(iso(redondearInstanteArriba(alineado, 30, BA))).toBe(iso(alineado));
  });

  it('un milisegundo pasado de la marca ya cuenta como la marca siguiente', () => {
    const pasado = new Date(local('2026-09-26', '09:30').getTime() + 1);
    expect(iso(redondearInstanteArriba(pasado, 30, BA))).toBe(iso(local('2026-09-26', '10:00')));
  });

  it('cruza la medianoche local', () => {
    expect(iso(redondearInstanteArriba(local('2026-09-26', '23:50'), 30, BA))).toBe(
      iso(inicioDelDia('2026-09-27', BA)),
    );
  });

  it('alinea al reloj local, no al UTC, cuando la zona tiene un offset de media hora', () => {
    const KATMANDU = 'Asia/Kathmandu'; // UTC+5:45
    const redondeado = redondearInstanteArriba(new Date('2026-09-26T12:00:00Z'), 30, KATMANDU);
    // 12:00 UTC son las 17:45 locales; la marca siguiente son las 18:00 locales = 12:15 UTC.
    expect(iso(redondeado)).toBe('2026-09-26T12:15:00.000Z');
  });
});

describe('sumarMeses', () => {
  it('suma meses calendario y cruza el año', () => {
    expect(sumarMeses('2023-09-20', 12)).toBe('2024-09-20');
    expect(sumarMeses('2026-11-15', 3)).toBe('2027-02-15');
  });

  it('si el día no existe en el mes de llegada, queda en su último día', () => {
    expect(sumarMeses('2023-01-31', 1)).toBe('2023-02-28');
    expect(sumarMeses('2024-02-29', 12)).toBe('2025-02-28');
  });
});

describe('diferenciaEnDias', () => {
  it('cuenta días calendario, con signo', () => {
    expect(diferenciaEnDias('2026-09-30', '2026-10-03')).toBe(3);
    expect(diferenciaEnDias('2026-10-03', '2026-09-30')).toBe(-3);
    expect(diferenciaEnDias('2026-10-03', '2026-10-03')).toBe(0);
  });
});
