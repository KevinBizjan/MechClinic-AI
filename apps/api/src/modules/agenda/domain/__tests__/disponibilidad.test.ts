import { describe, expect, it } from 'vitest';
import { fechaLocalDe, finDelDia, inicioDelDia, instanteLocal, type Rango } from '../../../../shared/time';
import {
  calcularFranjasDisponibles,
  type EntradaDisponibilidad,
  type FranjaDisponible,
  type HorarioHabil,
} from '../disponibilidad';

const BA = 'America/Argentina/Buenos_Aires';
const NY = 'America/New_York';

const LUNES = '2026-09-21';
const MARTES = '2026-09-22';
const VIERNES = '2026-09-25';
const SABADO = '2026-09-26';
const DOMINGO = '2026-09-27';

const local = (fecha: string, hhmm: string) => instanteLocal(fecha, hhmm, BA);
const rango = (desde: string, hasta: string, fecha = LUNES): Rango => ({
  inicio: local(fecha, desde),
  fin: local(fecha, hasta),
});

const formatoHora = new Intl.DateTimeFormat('en-GB', {
  timeZone: BA,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const horas = (franjas: FranjaDisponible[]) => franjas.map((franja) => formatoHora.format(franja.inicio));
const libresPorHora = (franjas: FranjaDisponible[]) =>
  Object.fromEntries(franjas.map((franja) => [formatoHora.format(franja.inicio), franja.puestosLibres]));

// Los del seed (docs/03 §8): lunes a viernes 08–12 y 14–18, sábados 08–12.
const SEMANA: HorarioHabil[] = [
  ...[1, 2, 3, 4, 5].flatMap((diaSemana) => [
    { diaSemana, horaDesde: '08:00:00', horaHasta: '12:00:00' },
    { diaSemana, horaDesde: '14:00:00', horaHasta: '18:00:00' },
  ]),
  { diaSemana: 6, horaDesde: '08:00:00', horaHasta: '12:00:00' },
];
const lunes = (...franjas: [string, string][]): HorarioHabil[] =>
  franjas.map(([horaDesde, horaHasta]) => ({ diaSemana: 1, horaDesde, horaHasta }));

const UN_PUESTO = [{ id: 1, orden: 1 }];
const DOS_PUESTOS = [
  { id: 1, orden: 1 },
  { id: 2, orden: 2 },
];

// El domingo anterior: lejos del lunes, así la anticipación mínima no interviene salvo que el test la mueva.
const AHORA = local('2026-09-20', '09:00');

const entrada = (cambios: Partial<EntradaDisponibilidad> = {}): EntradaDisponibilidad => ({
  desde: LUNES,
  hasta: LUNES,
  duracionMin: 60,
  granularidadMin: 30,
  zona: BA,
  anticipacionMinimaMin: 120,
  horizonteDias: 30,
  ahora: AHORA,
  horarios: SEMANA,
  bloqueos: [],
  turnos: [],
  puestos: UN_PUESTO,
  ...cambios,
});

const MANANA_DE_60 = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00'];
const TARDE_DE_60 = ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00'];

describe('calcularFranjasDisponibles', () => {
  describe('franjas hábiles', () => {
    it('ofrece un inicio cada granularidad en las dos franjas del día, con la duración pedida', () => {
      const franjas = calcularFranjasDisponibles(entrada());

      expect(horas(franjas)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
      expect(franjas[0]?.inicio.toISOString()).toBe('2026-09-21T11:00:00.000Z');
      expect(franjas[0]?.fin.toISOString()).toBe('2026-09-21T12:00:00.000Z');
      expect(franjas.every((franja) => franja.fin.getTime() - franja.inicio.getTime() === 3_600_000)).toBe(
        true,
      );
    });

    it('el último inicio de cada franja es el que termina justo en su cierre', () => {
      const franjas = calcularFranjasDisponibles(entrada({ duracionMin: 90 }));

      expect(horas(franjas)).toContain('10:30');
      expect(horas(franjas)).not.toContain('11:00');
      expect(horas(franjas)).toContain('16:30');
      expect(horas(franjas)).not.toContain('17:00');
    });

    it('un turno cortado no cruza el corte del mediodía', () => {
      const franjas = calcularFranjasDisponibles(entrada({ duracionMin: 120 }));

      expect(horas(franjas)).toEqual([
        '08:00',
        '08:30',
        '09:00',
        '09:30',
        '10:00',
        '14:00',
        '14:30',
        '15:00',
        '15:30',
        '16:00',
      ]);
      const mediodia = local(LUNES, '12:00').getTime();
      expect(franjas.some((f) => f.inicio.getTime() < mediodia && f.fin.getTime() > mediodia)).toBe(false);
    });

    it('dos franjas pegadas no se unen: ningún turno cruza el límite entre ellas', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ horarios: lunes(['08:00', '12:00'], ['12:00', '16:00']), duracionMin: 120 }),
      );

      expect(horas(franjas)).toEqual([
        '08:00',
        '08:30',
        '09:00',
        '09:30',
        '10:00',
        '12:00',
        '12:30',
        '13:00',
        '13:30',
        '14:00',
      ]);
    });

    it('una duración que no entra en ninguna franja no ofrece nada', () => {
      expect(calcularFranjasDisponibles(entrada({ duracionMin: 300 }))).toEqual([]);
      expect(calcularFranjasDisponibles(entrada({ duracionMin: 241 }))).toEqual([]);
    });

    it('una duración exacta a la franja ofrece un único inicio por franja', () => {
      expect(horas(calcularFranjasDisponibles(entrada({ duracionMin: 240 })))).toEqual(['08:00', '14:00']);
    });

    it('una duración que no es múltiplo de la granularidad se redondea hacia arriba', () => {
      const franjas = calcularFranjasDisponibles(entrada({ duracionMin: 45 }));

      expect(horas(franjas)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
      expect(franjas.every((franja) => franja.fin.getTime() - franja.inicio.getTime() === 3_600_000)).toBe(
        true,
      );
    });

    it('una duración múltiplo de la granularidad se respeta sin redondeo', () => {
      const franjas = calcularFranjasDisponibles(entrada({ duracionMin: 45, granularidadMin: 15 }));

      expect(horas(franjas).slice(0, 4)).toEqual(['08:00', '08:15', '08:30', '08:45']);
      expect(franjas.every((franja) => franja.fin.getTime() - franja.inicio.getTime() === 45 * 60_000)).toBe(
        true,
      );
    });

    it('con granularidad de 60 min los inicios son horas en punto', () => {
      expect(horas(calcularFranjasDisponibles(entrada({ granularidadMin: 60 })))).toEqual([
        '08:00',
        '09:00',
        '10:00',
        '11:00',
        '14:00',
        '15:00',
        '16:00',
        '17:00',
      ]);
    });

    it('una franja que arranca fuera de la grilla ofrece desde la marca siguiente', () => {
      const franjas = calcularFranjasDisponibles(entrada({ horarios: lunes(['08:10', '12:00']) }));

      expect(horas(franjas)).toEqual(['08:30', '09:00', '09:30', '10:00', '10:30', '11:00']);
    });

    it('una franja que termina fuera de la grilla no admite el turno que se pasa del cierre', () => {
      const franjas = calcularFranjasDisponibles(entrada({ horarios: lunes(['08:00', '11:45']) }));

      expect(horas(franjas)).toEqual(['08:00', '08:30', '09:00', '09:30', '10:00', '10:30']);
    });

    it('un día sin franjas, como el domingo, no ofrece nada', () => {
      expect(calcularFranjasDisponibles(entrada({ desde: DOMINGO, hasta: DOMINGO }))).toEqual([]);
    });

    it('el sábado sólo ofrece la mañana', () => {
      const franjas = calcularFranjasDisponibles(entrada({ desde: SABADO, hasta: SABADO }));

      expect(horas(franjas)).toEqual(MANANA_DE_60);
    });

    it('recorre varios días en orden cronológico, saltando los días sin franjas', () => {
      const franjas = calcularFranjasDisponibles(entrada({ desde: VIERNES, hasta: '2026-09-28' }));

      expect(franjas).toHaveLength(14 + 7 + 14);
      const inicios = franjas.map((franja) => franja.inicio.getTime());
      expect(inicios).toEqual([...inicios].sort((a, b) => a - b));
      expect([...new Set(franjas.map((f) => fechaLocalDe(f.inicio, BA)))]).toEqual([
        VIERNES,
        SABADO,
        '2026-09-28',
      ]);
    });

    it('un rango invertido o sin horarios no ofrece nada', () => {
      expect(calcularFranjasDisponibles(entrada({ desde: MARTES, hasta: LUNES }))).toEqual([]);
      expect(calcularFranjasDisponibles(entrada({ horarios: [] }))).toEqual([]);
    });

    it('interpreta las franjas en la zona del taller', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ zona: NY, ahora: instanteLocal('2026-09-20', '09:00', NY) }),
      );

      // Septiembre en Nueva York es UTC−4: las 08:00 locales son las 12:00 UTC (en Buenos Aires, las 11:00).
      expect(franjas[0]?.inicio.toISOString()).toBe('2026-09-21T12:00:00.000Z');
    });
  });

  describe('bloqueos', () => {
    it('un bloqueo global de todo el día (feriado) no deja ningún horario', () => {
      const feriado = {
        puestoId: null,
        rango: { inicio: inicioDelDia(LUNES, BA), fin: finDelDia(LUNES, BA) },
      };

      expect(calcularFranjasDisponibles(entrada({ bloqueos: [feriado], puestos: DOS_PUESTOS }))).toEqual([]);
    });

    it('un feriado sólo afecta a su día', () => {
      const feriado = {
        puestoId: null,
        rango: { inicio: inicioDelDia(LUNES, BA), fin: finDelDia(LUNES, BA) },
      };
      const franjas = calcularFranjasDisponibles(
        entrada({ desde: LUNES, hasta: MARTES, bloqueos: [feriado] }),
      );

      expect(franjas).toHaveLength(14);
      expect(new Set(franjas.map((f) => fechaLocalDe(f.inicio, BA)))).toEqual(new Set([MARTES]));
    });

    it('un bloqueo global parcial recorta las franjas de todos los puestos', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ bloqueos: [{ puestoId: null, rango: rango('14:00', '16:00') }], puestos: DOS_PUESTOS }),
      );

      expect(horas(franjas)).toEqual([...MANANA_DE_60, '16:00', '16:30', '17:00']);
      expect(franjas.every((franja) => franja.puestosLibres.length === 2)).toBe(true);
    });

    it('un bloqueo de un solo puesto deja libre al otro', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ bloqueos: [{ puestoId: 1, rango: rango('09:00', '10:00') }], puestos: DOS_PUESTOS }),
      );

      expect(horas(franjas)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
      const libres = libresPorHora(franjas);
      expect(libres['08:00']).toEqual([1, 2]);
      expect(libres['08:30']).toEqual([2]);
      expect(libres['09:00']).toEqual([2]);
      expect(libres['09:30']).toEqual([2]);
      expect(libres['10:00']).toEqual([1, 2]);
    });

    it('el bloqueo del único puesto quita esos horarios', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ bloqueos: [{ puestoId: 1, rango: rango('09:00', '10:00') }] }),
      );

      expect(horas(franjas)).toEqual(['08:00', '10:00', '10:30', '11:00', ...TARDE_DE_60]);
    });

    it('un bloqueo en la pausa del mediodía no cambia nada', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ bloqueos: [{ puestoId: null, rango: rango('12:00', '14:00') }] }),
      );

      expect(horas(franjas)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
    });

    it('un bloqueo que empieza antes de abrir el taller recorta sólo lo que se pisa', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ bloqueos: [{ puestoId: null, rango: rango('06:00', '09:00') }] }),
      );

      expect(horas(franjas)).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00', ...TARDE_DE_60]);
    });

    it('un bloqueo de un puesto inactivo (fuera de la lista) se ignora', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ bloqueos: [{ puestoId: 99, rango: rango('08:00', '18:00') }] }),
      );

      expect(horas(franjas)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
    });
  });

  describe('turnos y puestos', () => {
    it('un turno activo ocupa su puesto: los horarios que lo pisan desaparecen', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ turnos: [{ puestoId: 1, rango: rango('09:00', '10:00') }] }),
      );

      expect(horas(franjas)).toEqual(['08:00', '10:00', '10:30', '11:00', ...TARDE_DE_60]);
    });

    it('un turno contiguo no bloquea (el rango es semiabierto)', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ turnos: [{ puestoId: 1, rango: rango('09:00', '10:00') }] }),
      );

      expect(horas(franjas)).toContain('08:00');
      expect(horas(franjas)).toContain('10:00');
    });

    it('con un puesto ocupado queda el otro; con los dos ocupados no hay horario', () => {
      const turno1 = { puestoId: 1, rango: rango('09:00', '10:00') };
      const turno2 = { puestoId: 2, rango: rango('09:00', '10:00') };

      const conUnoOcupado = libresPorHora(
        calcularFranjasDisponibles(entrada({ turnos: [turno1], puestos: DOS_PUESTOS })),
      );
      expect(conUnoOcupado['09:00']).toEqual([2]);
      expect(conUnoOcupado['08:30']).toEqual([2]);

      const conAmbos = horas(
        calcularFranjasDisponibles(entrada({ turnos: [turno1, turno2], puestos: DOS_PUESTOS })),
      );
      expect(conAmbos).not.toContain('08:30');
      expect(conAmbos).not.toContain('09:00');
      expect(conAmbos).not.toContain('09:30');
      expect(conAmbos).toContain('08:00');
      expect(conAmbos).toContain('10:00');
    });

    it('un turno que arranca antes de la franja sólo ocupa lo que se pisa', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ turnos: [{ puestoId: 1, rango: rango('07:00', '09:00') }] }),
      );

      expect(horas(franjas)[0]).toBe('09:00');
    });

    it('turnos pegados dejan una ventana demasiado corta y no ofrecen nada en ella', () => {
      const turnos = [
        { puestoId: 1, rango: rango('08:00', '08:30') },
        { puestoId: 1, rango: rango('09:00', '12:00') },
      ];

      expect(
        horas(calcularFranjasDisponibles(entrada({ turnos, horarios: lunes(['08:00', '12:00']) }))),
      ).toEqual([]);
    });

    it('un turno de un puesto que no está en la lista se ignora', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ turnos: [{ puestoId: 99, rango: rango('08:00', '18:00') }] }),
      );

      expect(horas(franjas)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
    });

    it('sin puestos activos no hay horarios', () => {
      expect(calcularFranjasDisponibles(entrada({ puestos: [] }))).toEqual([]);
    });

    it('lista los puestos libres en el orden de asignación, no en el que llegaron', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({
          puestos: [
            { id: 5, orden: 2 },
            { id: 3, orden: 1 },
            { id: 4, orden: 1 },
          ],
        }),
      );

      expect(franjas[0]?.puestosLibres).toEqual([3, 4, 5]);
    });

    it('un horario libre sólo en uno de los puestos igual se ofrece, con ese puesto', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ turnos: [{ puestoId: 1, rango: rango('08:00', '12:00') }], puestos: DOS_PUESTOS }),
      );

      expect(libresPorHora(franjas)['08:00']).toEqual([2]);
      expect(libresPorHora(franjas)['14:00']).toEqual([1, 2]);
    });

    it('no modifica las entradas', () => {
      const dato = entrada({
        turnos: [{ puestoId: 1, rango: rango('09:00', '10:00') }],
        puestos: [
          { id: 2, orden: 2 },
          { id: 1, orden: 1 },
        ],
      });
      const copia = structuredClone(dato);

      calcularFranjasDisponibles(dato);

      expect(dato).toEqual(copia);
    });
  });

  describe('anticipación mínima', () => {
    it('no ofrece horarios anteriores a ahora + la anticipación, redondeado a la grilla', () => {
      const franjas = calcularFranjasDisponibles(entrada({ ahora: local(LUNES, '08:10') }));

      // 08:10 + 2 h = 10:10 → el primer inicio de la grilla es 10:30.
      expect(horas(franjas)).toEqual(['10:30', '11:00', ...TARDE_DE_60]);
    });

    it('un horario justo en el límite de la anticipación sí se ofrece', () => {
      const franjas = calcularFranjasDisponibles(entrada({ ahora: local(LUNES, '08:00') }));

      expect(horas(franjas)[0]).toBe('10:00');
    });

    it('un milisegundo antes del límite el horario ya no se ofrece', () => {
      const casiAhora = new Date(local(LUNES, '08:00').getTime() + 1);

      expect(horas(calcularFranjasDisponibles(entrada({ ahora: casiAhora })))[0]).toBe('10:30');
    });

    it('sin anticipación mínima se puede reservar desde ahora, pero no antes', () => {
      expect(
        horas(
          calcularFranjasDisponibles(entrada({ ahora: local(LUNES, '09:00'), anticipacionMinimaMin: 0 })),
        )[0],
      ).toBe('09:00');
      expect(
        horas(
          calcularFranjasDisponibles(entrada({ ahora: local(LUNES, '09:01'), anticipacionMinimaMin: 0 })),
        )[0],
      ).toBe('09:30');
    });

    it('una anticipación que pasa del cierre del día lo deja sin horarios', () => {
      const franjas = calcularFranjasDisponibles(entrada({ ahora: local(LUNES, '16:30') }));

      expect(franjas).toEqual([]);
    });

    it('esa misma anticipación hace que el día siguiente empiece a su hora de apertura', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ desde: LUNES, hasta: MARTES, ahora: local(LUNES, '16:30') }),
      );

      expect(fechaLocalDe(franjas[0]?.inicio ?? new Date(0), BA)).toBe(MARTES);
      expect(horas(franjas)[0]).toBe('08:00');
    });

    it('no ofrece días pasados', () => {
      const franjas = calcularFranjasDisponibles(entrada({ desde: '2026-09-14', hasta: LUNES }));

      expect(new Set(franjas.map((f) => fechaLocalDe(f.inicio, BA)))).toEqual(new Set([LUNES]));
    });
  });

  describe('horizonte', () => {
    it('ofrece hasta el último día del horizonte, entero, y ni uno más', () => {
      const franjas = calcularFranjasDisponibles(
        entrada({ desde: LUNES, hasta: '2026-09-25', horizonteDias: 2 }),
      );

      // Hoy es el domingo 20: con 2 días el último ofrecido es el martes 22.
      expect([...new Set(franjas.map((f) => fechaLocalDe(f.inicio, BA)))]).toEqual([LUNES, MARTES]);
      expect(franjas.filter((f) => fechaLocalDe(f.inicio, BA) === MARTES)).toHaveLength(14);
    });

    it('el horizonte se cuenta desde el día local de ahora, aunque en UTC ya sea otro día', () => {
      // 22:00 locales del domingo = 01:00 UTC del lunes.
      const franjas = calcularFranjasDisponibles(
        entrada({ desde: LUNES, hasta: '2026-09-25', horizonteDias: 1, ahora: local('2026-09-20', '22:00') }),
      );

      expect([...new Set(franjas.map((f) => fechaLocalDe(f.inicio, BA)))]).toEqual([LUNES]);
    });

    it('si el rango pedido termina antes del horizonte, manda el rango', () => {
      const franjas = calcularFranjasDisponibles(entrada({ desde: LUNES, hasta: LUNES, horizonteDias: 30 }));

      expect(new Set(franjas.map((f) => fechaLocalDe(f.inicio, BA)))).toEqual(new Set([LUNES]));
    });

    it('un rango entero fuera del horizonte no ofrece nada', () => {
      expect(
        calcularFranjasDisponibles(entrada({ desde: '2026-10-30', hasta: '2026-11-05', horizonteDias: 30 })),
      ).toEqual([]);
    });
  });

  describe('entradas inválidas', () => {
    it.each([0, -30, Number.NaN])('rechaza una duración de %s min', (duracionMin) => {
      expect(() => calcularFranjasDisponibles(entrada({ duracionMin }))).toThrow('duración');
    });

    it.each([0, -15, Number.NaN])('rechaza una granularidad de %s min', (granularidadMin) => {
      expect(() => calcularFranjasDisponibles(entrada({ granularidadMin }))).toThrow('granularidad');
    });
  });
});
