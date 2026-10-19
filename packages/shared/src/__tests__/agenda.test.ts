import { describe, expect, it } from 'vitest';
import {
  bloqueoAltaSchema,
  horarioHabilAltaSchema,
  listarBloqueosQuerySchema,
  listarPuestosQuerySchema,
  puestoAltaSchema,
  puestoEdicionSchema,
} from '../index';

const mensajes = (resultado: { success: boolean; error?: { issues: { message: string }[] } }) =>
  resultado.error?.issues.map((issue) => issue.message) ?? [];

describe('puestoAltaSchema', () => {
  it('normaliza el código a mayúsculas sin espacios alrededor y deja el orden opcional', () => {
    expect(puestoAltaSchema.parse({ codigo: ' box2 ', nombre: ' Box 2 ', tipo: 'BOX' })).toEqual({
      codigo: 'BOX2',
      nombre: 'Box 2',
      tipo: 'BOX',
    });
  });

  it('acepta un orden explícito', () => {
    expect(
      puestoAltaSchema.parse({ codigo: 'E1', nombre: 'Elevador 1', tipo: 'ELEVADOR', orden: 3 }).orden,
    ).toBe(3);
  });

  it.each([
    ['un código vacío', { codigo: '  ', nombre: 'X', tipo: 'BOX' }],
    ['un código con espacios', { codigo: 'BOX 2', nombre: 'X', tipo: 'BOX' }],
    ['un código de más de 20 caracteres', { codigo: 'A'.repeat(21), nombre: 'X', tipo: 'BOX' }],
    ['un nombre vacío', { codigo: 'E1', nombre: ' ', tipo: 'BOX' }],
    ['un tipo desconocido', { codigo: 'E1', nombre: 'X', tipo: 'RAMPA' }],
    ['un orden negativo', { codigo: 'E1', nombre: 'X', tipo: 'BOX', orden: -1 }],
    ['un orden fuera de smallint', { codigo: 'E1', nombre: 'X', tipo: 'BOX', orden: 40_000 }],
  ])('rechaza %s', (_caso, datos) => {
    expect(puestoAltaSchema.safeParse(datos).success).toBe(false);
  });
});

describe('puestoEdicionSchema', () => {
  it('acepta cambios parciales, incluido desactivar', () => {
    expect(puestoEdicionSchema.parse({ activo: false })).toEqual({ activo: false });
    expect(puestoEdicionSchema.parse({ codigo: 'e2', orden: 4 })).toEqual({ codigo: 'E2', orden: 4 });
  });

  it('rechaza un cuerpo sin ningún campo', () => {
    expect(mensajes(puestoEdicionSchema.safeParse({}))).toEqual(['Enviá al menos un campo a modificar.']);
  });
});

describe('listarPuestosQuerySchema', () => {
  it('traduce true y false, y deja el filtro ausente como indefinido', () => {
    expect(listarPuestosQuerySchema.parse({ activo: 'true' }).activo).toBe(true);
    expect(listarPuestosQuerySchema.parse({ activo: 'false' }).activo).toBe(false);
    expect(listarPuestosQuerySchema.parse({}).activo).toBeUndefined();
  });

  it('rechaza cualquier otro valor', () => {
    expect(listarPuestosQuerySchema.safeParse({ activo: 'si' }).success).toBe(false);
  });
});

describe('horarioHabilAltaSchema', () => {
  const franja = { diaSemana: 1, horaDesde: '08:00', horaHasta: '12:00' };

  it('acepta una franja válida', () => {
    expect(horarioHabilAltaSchema.parse(franja)).toEqual(franja);
  });

  it('acepta 24:00 como cierre, no como apertura', () => {
    expect(
      horarioHabilAltaSchema.safeParse({ ...franja, horaDesde: '22:00', horaHasta: '24:00' }).success,
    ).toBe(true);
    expect(
      horarioHabilAltaSchema.safeParse({ ...franja, horaDesde: '24:00', horaHasta: '24:00' }).success,
    ).toBe(false);
  });

  it.each([
    ['un cierre igual a la apertura', { horaDesde: '08:00', horaHasta: '08:00' }],
    ['un cierre anterior a la apertura', { horaDesde: '12:00', horaHasta: '08:00' }],
    ['una hora de un solo dígito', { horaDesde: '8:00' }],
    ['minutos fuera de rango', { horaHasta: '12:60' }],
    ['segundos', { horaHasta: '12:00:00' }],
    ['un cierre pasado de 24:00', { horaHasta: '24:30' }],
    ['el día 0', { diaSemana: 0 }],
    ['el día 8', { diaSemana: 8 }],
    ['un día con decimales', { diaSemana: 1.5 }],
  ])('rechaza %s', (_caso, cambios) => {
    expect(horarioHabilAltaSchema.safeParse({ ...franja, ...cambios }).success).toBe(false);
  });

  it('marca el error de orden en horaHasta', () => {
    const resultado = horarioHabilAltaSchema.safeParse({ ...franja, horaHasta: '07:00' });
    expect(resultado.error?.issues[0]?.path).toEqual(['horaHasta']);
  });
});

describe('bloqueoAltaSchema', () => {
  const porHoras = {
    motivo: ' Mantenimiento ',
    inicio: '2026-09-17T08:00:00-03:00',
    fin: '2026-09-17T10:00:00-03:00',
  };

  it('un bloqueo por horas sin puesto es de todo el taller', () => {
    expect(bloqueoAltaSchema.parse(porHoras)).toEqual({
      puestoId: null,
      motivo: 'Mantenimiento',
      tipo: 'HORAS',
      inicio: porHoras.inicio,
      fin: porHoras.fin,
    });
  });

  it('un bloqueo por días lleva el puesto elegido', () => {
    expect(
      bloqueoAltaSchema.parse({ puestoId: 3, motivo: 'Feriado', desde: '2026-10-12', hasta: '2026-10-12' }),
    ).toEqual({ puestoId: 3, motivo: 'Feriado', tipo: 'DIAS', desde: '2026-10-12', hasta: '2026-10-12' });
  });

  it('acepta un puestoId nulo como todo el taller', () => {
    expect(bloqueoAltaSchema.parse({ ...porHoras, puestoId: null }).puestoId).toBeNull();
  });

  it('acepta instantes en UTC', () => {
    expect(
      bloqueoAltaSchema.safeParse({
        motivo: 'X',
        inicio: '2026-09-17T11:00:00Z',
        fin: '2026-09-17T13:00:00Z',
      }).success,
    ).toBe(true);
  });

  it.each([
    ['sin ningún límite', { motivo: 'X' }],
    ['mezclando horas y días', { ...porHoras, desde: '2026-09-17', hasta: '2026-09-17' }],
    ['con sólo el inicio', { motivo: 'X', inicio: porHoras.inicio }],
    ['con sólo el fin', { motivo: 'X', fin: porHoras.fin }],
    ['con sólo el primer día', { motivo: 'X', desde: '2026-09-17' }],
    ['con sólo el último día', { motivo: 'X', hasta: '2026-09-17' }],
    ['con un fin igual al inicio', { motivo: 'X', inicio: porHoras.inicio, fin: porHoras.inicio }],
    ['con un fin anterior al inicio', { motivo: 'X', inicio: porHoras.fin, fin: porHoras.inicio }],
    ['con el último día antes del primero', { motivo: 'X', desde: '2026-09-18', hasta: '2026-09-17' }],
    [
      'con un instante sin offset',
      { motivo: 'X', inicio: '2026-09-17T08:00:00', fin: '2026-09-17T10:00:00' },
    ],
    ['con una fecha inexistente', { motivo: 'X', desde: '2026-02-30', hasta: '2026-03-01' }],
    ['sin motivo', { ...porHoras, motivo: '  ' }],
    ['con un puesto inválido', { ...porHoras, puestoId: 0 }],
    ['con un puesto fuera del rango de un smallint', { ...porHoras, puestoId: 32_768 }],
  ])('rechaza un bloqueo %s', (_caso, datos) => {
    expect(bloqueoAltaSchema.safeParse(datos).success).toBe(false);
  });

  it('señala el campo que falta o está mal', () => {
    const pathDe = (datos: object) => bloqueoAltaSchema.safeParse(datos).error?.issues[0]?.path;
    expect(pathDe({ motivo: 'X', inicio: porHoras.inicio })).toEqual(['fin']);
    expect(pathDe({ motivo: 'X', fin: porHoras.fin })).toEqual(['inicio']);
    expect(pathDe({ motivo: 'X', inicio: porHoras.fin, fin: porHoras.inicio })).toEqual(['fin']);
    expect(pathDe({ motivo: 'X', desde: '2026-09-17' })).toEqual(['hasta']);
    expect(pathDe({ motivo: 'X', hasta: '2026-09-17' })).toEqual(['desde']);
    expect(pathDe({ motivo: 'X', desde: '2026-09-18', hasta: '2026-09-17' })).toEqual(['hasta']);
  });
});

describe('listarBloqueosQuerySchema', () => {
  it('todos los filtros son opcionales', () => {
    expect(listarBloqueosQuerySchema.parse({})).toEqual({});
  });

  it('convierte el puesto del query string a número', () => {
    expect(listarBloqueosQuerySchema.parse({ puestoId: '4', desde: '2026-09-01' })).toEqual({
      puestoId: 4,
      desde: '2026-09-01',
    });
  });

  it('rechaza un rango invertido y un puesto inválido', () => {
    expect(listarBloqueosQuerySchema.safeParse({ desde: '2026-09-02', hasta: '2026-09-01' }).success).toBe(
      false,
    );
    expect(listarBloqueosQuerySchema.safeParse({ puestoId: 'x' }).success).toBe(false);
  });
});
