import type { BloqueoDTO, HorarioHabilDTO, PuestoDTO, TurnoDTO } from '@taller/shared';
import { describe, expect, it } from 'vitest';
import { instanteDelTaller } from '@/lib/fechas';
import {
  armarFilas,
  capacidadDelDia,
  columnasDe,
  columnasLibres,
  crearEscala,
  describirTramos,
  diasParaElegir,
  type FilaPuesto,
  formatearHoras,
  minutoDelDia,
  primerMinutoReservable,
  renglonesDeLaFila,
  restarTramos,
  tramosHabiles,
  tramosNoHabiles,
  unirTramos,
} from '../grilla';

const DIA = '2030-01-07'; // lunes
const en = (hora: string, dia = DIA) => instanteDelTaller(dia, hora);
const tramo = (desde: number, hasta: number) => ({ desdeMin: desde * 60, hastaMin: hasta * 60 });

const puesto = (id: number, cambios: Partial<PuestoDTO> = {}): PuestoDTO => ({
  id,
  codigo: `P${id}`,
  nombre: `Puesto ${id}`,
  tipo: 'ELEVADOR',
  orden: id,
  activo: true,
  creadoEn: en('00:00'),
  actualizadoEn: en('00:00'),
  ...cambios,
});

const turno = (
  id: number,
  puestoId: number,
  desde: string,
  hasta: string,
  cambios: Partial<TurnoDTO> = {},
): TurnoDTO => ({
  id,
  estado: 'CONFIRMADO',
  origen: 'MOSTRADOR',
  inicio: en(desde),
  fin: en(hasta),
  motivo: null,
  expiraEn: null,
  puesto: { id: puestoId, codigo: `P${puestoId}`, nombre: `Puesto ${puestoId}` },
  subsistema: null,
  vehiculo: { id, patente: `AA${id}00AA`, marca: 'Fiat', modelo: 'Cronos' },
  cliente: { id: 1, nombre: 'Ana', apellido: null },
  triajeId: null,
  severidad: null,
  confianza: null,
  resumenTecnico: null,
  creadoEn: en('00:00'),
  actualizadoEn: en('00:00'),
  ...cambios,
});

const bloqueo = (id: number, puestoId: number | null, desde: string, hasta: string): BloqueoDTO => ({
  id,
  puestoId,
  inicio: en(desde),
  fin: en(hasta),
  motivo: 'Mantenimiento',
  creadoPor: 1,
  creadoEn: en('00:00'),
});

const franja = (diaSemana: number, horaDesde: string, horaHasta: string): HorarioHabilDTO => ({
  id: 1,
  diaSemana,
  horaDesde,
  horaHasta,
});
/** La única fila de un armado con un solo puesto. */
const unaFila = (turnos: TurnoDTO[], bloqueos: BloqueoDTO[] = []): FilaPuesto => {
  const [fila] = armarFilas([puesto(1)], turnos, bloqueos, DIA);
  if (!fila) throw new Error('Sin fila');
  return fila;
};
const HORARIOS = [franja(1, '08:00', '12:00'), franja(1, '14:00', '18:00'), franja(2, '08:00', '12:00')];

describe('tramos', () => {
  it('une los que se tocan o se pisan y descarta los vacíos', () => {
    expect(unirTramos([tramo(14, 18), tramo(8, 10), tramo(10, 12), tramo(9, 9), tramo(11, 13)])).toEqual([
      tramo(8, 13),
      tramo(14, 18),
    ]);
  });

  it('resta tramos: parte, recorta y quita', () => {
    expect(restarTramos([tramo(8, 18)], [tramo(10, 12), tramo(17, 20), tramo(6, 8)])).toEqual([
      tramo(8, 10),
      tramo(12, 17),
    ]);
    expect(restarTramos([tramo(8, 12)], [tramo(7, 13)])).toEqual([]);
    expect(restarTramos([tramo(8, 12)], [])).toEqual([tramo(8, 12)]);
  });

  it('toma las franjas del día de la semana de la fecha', () => {
    expect(tramosHabiles(HORARIOS, DIA)).toEqual([tramo(8, 12), tramo(14, 18)]);
    expect(tramosHabiles(HORARIOS, '2030-01-08')).toEqual([tramo(8, 12)]);
    expect(tramosHabiles(HORARIOS, '2030-01-06')).toEqual([]);
  });

  it('calcula el minuto del día en la hora del taller y recorta lo que cae en otro día', () => {
    expect(minutoDelDia(en('09:30'), DIA)).toBe(570);
    expect(minutoDelDia(en('09:30', '2030-01-06'), DIA)).toBe(0);
    expect(minutoDelDia(en('00:00', '2030-01-08'), DIA)).toBe(1440);
  });

  it('describe los tramos como los muestra la leyenda', () => {
    expect(describirTramos([tramo(12, 14)])).toBe('12:00 a 14:00');
    expect(describirTramos([tramo(12, 14), tramo(17, 18)])).toBe('12:00 a 14:00 y 17:00 a 18:00');
  });
});

describe('escala', () => {
  it('cubre el horario en horas enteras y marca cada hora', () => {
    const escala = crearEscala([tramo(8, 12), tramo(14, 18)], 30);

    expect(escala).toMatchObject({ inicioMin: 480, finMin: 1080, pasoMin: 30, columnas: 20 });
    expect(escala.horas).toHaveLength(10);
    expect(escala.horas[0]).toEqual({ hora: '08:00', columna: 0 });
    expect(escala.horas[9]).toEqual({ hora: '17:00', columna: 18 });
  });

  it('redondea hacia afuera y suma los turnos que quedan fuera del horario', () => {
    const escala = crearEscala([{ desdeMin: 8 * 60 + 30, hastaMin: 17 * 60 + 15 }, tramo(19, 20)], 15);

    expect(escala.inicioMin).toBe(480);
    expect(escala.finMin).toBe(1200);
    expect(escala.columnas).toBe(48);
  });

  it('sin tramos usa el horario típico', () => {
    expect(crearEscala([], 60)).toMatchObject({ inicioMin: 480, finMin: 1080, columnas: 10 });
  });

  it('ubica un tramo en columnas, recortado a la escala y con al menos una', () => {
    const escala = crearEscala([tramo(8, 18)], 30);

    expect(columnasDe(escala, { desdeMin: 10 * 60 + 30, hastaMin: 12 * 60 })).toEqual({ desde: 5, hasta: 8 });
    expect(columnasDe(escala, { desdeMin: 6 * 60, hastaMin: 9 * 60 })).toEqual({ desde: 0, hasta: 2 });
    expect(columnasDe(escala, { desdeMin: 10 * 60 + 5, hastaMin: 10 * 60 + 10 })).toEqual({
      desde: 4,
      hasta: 5,
    });
    expect(columnasDe(escala, tramo(19, 20))).toBeNull();
  });

  it('raya lo que queda fuera del horario hábil', () => {
    const escala = crearEscala([tramo(8, 12), tramo(14, 18)], 30);

    expect(tramosNoHabiles(escala, [tramo(8, 12), tramo(14, 18)])).toEqual([tramo(12, 14)]);
    expect(tramosNoHabiles(escala, [])).toEqual([tramo(8, 18)]);
  });
});

describe('armarFilas', () => {
  const puestos = [puesto(2), puesto(1), puesto(3, { activo: false }), puesto(4, { activo: false })];

  it('ordena los puestos y deja los inactivos sólo si tuvieron turnos ese día', () => {
    const filas = armarFilas(puestos, [turno(1, 4, '09:00', '10:00')], [], DIA);

    expect(filas.map((f) => f.puesto.id)).toEqual([1, 2, 4]);
  });

  it('no dibuja los cancelados ni los ausentes', () => {
    const filas = armarFilas(
      puestos,
      [
        turno(1, 1, '09:00', '10:00', { estado: 'CANCELADO' }),
        turno(2, 1, '10:00', '11:00', { estado: 'AUSENTE' }),
        turno(3, 1, '11:00', '12:00', { estado: 'COMPLETADO' }),
      ],
      [],
      DIA,
    );

    expect(filas[0]?.turnos.map((t) => t.id)).toEqual([3]);
  });

  it('un expirado que pisa a un turno vigente no se dibuja; uno que no pisa, sí', () => {
    const filas = armarFilas(
      puestos,
      [
        turno(1, 1, '09:00', '10:00', { estado: 'EXPIRADO' }),
        turno(2, 1, '09:30', '10:30'),
        turno(3, 1, '11:00', '12:00', { estado: 'EXPIRADO' }),
      ],
      [],
      DIA,
    );

    expect(filas[0]?.turnos.map((t) => t.id)).toEqual([2, 3]);
  });

  it('reparte los bloqueos: el de un puesto a ese puesto y el del taller a todos', () => {
    const filas = armarFilas(
      puestos,
      [],
      [bloqueo(1, 2, '08:00', '10:00'), bloqueo(2, null, '12:00', '14:00'), bloqueo(3, 1, '08:00', '09:00')],
      DIA,
    );

    expect(filas.map((f) => f.bloqueos.map((b) => b.bloqueo.id))).toEqual([
      [2, 3],
      [1, 2],
    ]);
  });

  it('ignora un bloqueo que no toca el día', () => {
    const otroDia = {
      ...bloqueo(1, null, '08:00', '10:00'),
      inicio: en('08:00', '2030-01-09'),
      fin: en('10:00', '2030-01-09'),
    };

    expect(armarFilas(puestos, [], [otroDia], DIA)[0]?.bloqueos).toEqual([]);
  });
});

describe('huecos libres', () => {
  const habiles = [tramo(8, 12), tramo(14, 18)];
  const escala = crearEscala(habiles, 60);
  const libres = (turnos: TurnoDTO[], bloqueos: BloqueoDTO[] = [], desde = 0) =>
    columnasLibres(escala, unaFila(turnos, bloqueos), habiles, desde, DIA);

  it('son las celdas del horario hábil sin turno ni bloqueo', () => {
    expect(libres([])).toEqual([0, 1, 2, 3, 6, 7, 8, 9]);
    expect(libres([turno(1, 1, '09:00', '10:30')])).toEqual([0, 3, 6, 7, 8, 9]);
    expect(libres([], [bloqueo(1, 1, '14:00', '16:00')])).toEqual([0, 1, 2, 3, 8, 9]);
  });

  it('un expirado, un completado o un cancelado no ocupan', () => {
    expect(
      libres([
        turno(1, 1, '08:00', '09:00', { estado: 'EXPIRADO' }),
        turno(2, 1, '09:00', '10:00', { estado: 'COMPLETADO' }),
      ]),
    ).toEqual([0, 1, 2, 3, 6, 7, 8, 9]);
  });

  it('no incluye lo que arranca antes del primer minuto reservable', () => {
    expect(libres([], [], 10 * 60)).toEqual([2, 3, 6, 7, 8, 9]);
    expect(libres([], [], Number.POSITIVE_INFINITY)).toEqual([]);
  });

  it('calcula desde cuándo se puede reservar según el día', () => {
    const ahora = new Date(en('10:30'));

    expect(primerMinutoReservable('2030-01-06', ahora)).toBe(Number.POSITIVE_INFINITY);
    expect(primerMinutoReservable(DIA, ahora)).toBe(630);
    expect(primerMinutoReservable('2030-01-08', ahora)).toBe(0);
  });
});

describe('capacidad del día', () => {
  const habiles = [tramo(8, 12), tramo(14, 18)];

  it('suma las horas hábiles de los puestos activos, descuenta los bloqueos y cuenta lo reservado', () => {
    const filas = armarFilas(
      [puesto(1), puesto(2)],
      [
        turno(1, 1, '08:00', '11:00'),
        turno(2, 2, '14:00', '15:30', { estado: 'PRE_RESERVADO' }),
        turno(3, 2, '16:00', '17:00', { estado: 'CANCELADO' }),
        turno(4, 2, '10:00', '11:00', { estado: 'EXPIRADO' }),
      ],
      [bloqueo(1, 2, '08:00', '10:00')],
      DIA,
    );

    // 2 puestos × 8 h − 2 h de bloqueo; 3 h + 1,5 h reservadas.
    expect(capacidadDelDia(filas, habiles, DIA)).toEqual({ totalMin: 14 * 60, usadoMin: 4.5 * 60 });
  });

  it('un puesto inactivo no suma capacidad pero sus turnos sí cuentan como usados', () => {
    const filas = armarFilas(
      [puesto(1), puesto(2, { activo: false })],
      [turno(1, 2, '09:00', '10:00')],
      [],
      DIA,
    );

    expect(capacidadDelDia(filas, habiles, DIA)).toEqual({ totalMin: 8 * 60, usadoMin: 60 });
  });

  it('formatea las horas con coma y a lo sumo un decimal', () => {
    expect(formatearHoras(870)).toBe('14,5');
    expect(formatearHoras(2400)).toBe('40');
    expect(formatearHoras(0)).toBe('0');
  });
});

describe('lista por puesto (móvil)', () => {
  const habiles = [tramo(8, 12), tramo(14, 18)];
  const renglones = (turnos: TurnoDTO[], bloqueos: BloqueoDTO[] = []) =>
    renglonesDeLaFila(unaFila(turnos, bloqueos), habiles, DIA).map((r) =>
      r.tipo === 'turno'
        ? `turno ${r.turno.id}`
        : r.tipo === 'bloqueo'
          ? `bloqueo ${r.bloqueo.id}`
          : `libre hasta ${r.tramo.hastaMin / 60}`,
    );

  it('marca como libre el hueco entre dos turnos que cae dentro del horario', () => {
    expect(renglones([turno(1, 1, '08:00', '11:00'), turno(2, 1, '14:00', '15:30')])).toEqual([
      'turno 1',
      'libre hasta 12',
      'turno 2',
    ]);
  });

  it('un hueco que cruza el mediodía se parte en dos', () => {
    expect(renglones([turno(1, 1, '09:00', '10:00'), turno(2, 1, '16:00', '17:00')])).toEqual([
      'turno 1',
      'libre hasta 12',
      'libre hasta 16',
      'turno 2',
    ]);
  });

  it('no lista lo libre antes del primero ni después del último, y mezcla bloqueos', () => {
    expect(renglones([turno(1, 1, '09:00', '10:00')])).toEqual(['turno 1']);
    expect(renglones([], [bloqueo(1, 1, '08:00', '10:00')])).toEqual(['bloqueo 1']);
    expect(renglones([turno(1, 1, '10:00', '11:00')], [bloqueo(1, 1, '08:00', '09:00')])).toEqual([
      'bloqueo 1',
      'libre hasta 10',
      'turno 1',
    ]);
  });

  it('turnos pegados no dejan hueco', () => {
    expect(renglones([turno(1, 1, '08:00', '09:00'), turno(2, 1, '09:00', '10:00')])).toEqual([
      'turno 1',
      'turno 2',
    ]);
  });
});

describe('navegación por día', () => {
  it('ofrece hoy y los dos próximos días abiertos, salteando el fin de semana', () => {
    const lunesAViernes = [1, 2, 3, 4, 5].map((dia) => franja(dia, '08:00', '18:00'));

    expect(diasParaElegir('2030-01-03', lunesAViernes)).toEqual(['2030-01-03', '2030-01-04', '2030-01-07']);
    expect(diasParaElegir('2030-01-05', lunesAViernes)).toEqual(['2030-01-05', '2030-01-07', '2030-01-08']);
  });

  it('sin horarios cargados ofrece días corridos', () => {
    expect(diasParaElegir('2030-01-05', [])).toEqual(['2030-01-05', '2030-01-06', '2030-01-07']);
  });
});
