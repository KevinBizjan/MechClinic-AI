import { describe, expect, it } from 'vitest';
import {
  cancelarTurnoSchema,
  disponibilidadQuerySchema,
  listarTurnosQuerySchema,
  MAX_DIAS_DISPONIBILIDAD,
  reprogramarTurnoSchema,
  turnoAltaSchema,
} from '../index';

describe('disponibilidadQuerySchema', () => {
  it('convierte el subsistema del query string y deja hasta ausente', () => {
    expect(disponibilidadQuerySchema.parse({ desde: '2030-01-07', subsistemaId: '3' })).toEqual({
      desde: '2030-01-07',
      subsistemaId: 3,
    });
  });

  it('acepta un rango y un solo día', () => {
    expect(
      disponibilidadQuerySchema.safeParse({ desde: '2030-01-07', hasta: '2030-01-07', subsistemaId: 1 })
        .success,
    ).toBe(true);
    expect(
      disponibilidadQuerySchema.safeParse({ desde: '2030-01-07', hasta: '2030-01-14', subsistemaId: 1 })
        .success,
    ).toBe(true);
  });

  it('acepta el máximo de días y rechaza uno más', () => {
    const hasta = (dias: number) => new Date(Date.UTC(2030, 0, 1 + dias)).toISOString().slice(0, 10);
    const consulta = (dias: number) => ({ desde: '2030-01-01', hasta: hasta(dias), subsistemaId: 1 });

    expect(disponibilidadQuerySchema.safeParse(consulta(MAX_DIAS_DISPONIBILIDAD - 1)).success).toBe(true);
    expect(disponibilidadQuerySchema.safeParse(consulta(MAX_DIAS_DISPONIBILIDAD)).success).toBe(false);
  });

  it.each([
    ['sin subsistema', { desde: '2030-01-07' }],
    ['sin día de inicio', { subsistemaId: 1 }],
    ['con un subsistema inválido', { desde: '2030-01-07', subsistemaId: '0' }],
    ['con un subsistema fuera del rango de un smallint', { desde: '2030-01-07', subsistemaId: '32768' }],
    ['con una fecha inexistente', { desde: '2030-02-30', subsistemaId: 1 }],
    ['con el último día antes del primero', { desde: '2030-01-08', hasta: '2030-01-07', subsistemaId: 1 }],
  ])('rechaza una consulta %s', (_caso, consulta) => {
    expect(disponibilidadQuerySchema.safeParse(consulta).success).toBe(false);
  });
});

describe('turnoAltaSchema', () => {
  const base = { vehiculoId: 4, subsistemaId: 2, inicio: '2030-01-07T08:00:00-03:00' };

  it('acepta un turno sin cliente (lo manda el ADMIN) ni motivo', () => {
    expect(turnoAltaSchema.parse(base)).toEqual(base);
  });

  it('normaliza el motivo y trata un campo vacío como ausente', () => {
    expect(turnoAltaSchema.parse({ ...base, motivo: '  Ruido al frenar ' }).motivo).toBe('Ruido al frenar');
    expect(turnoAltaSchema.parse({ ...base, motivo: '   ' }).motivo).toBeUndefined();
  });

  it('acepta el cliente que elige el mostrador', () => {
    expect(turnoAltaSchema.parse({ ...base, clienteId: 9 }).clienteId).toBe(9);
  });

  it.each([
    ['un inicio sin offset', { inicio: '2030-01-07T08:00:00' }],
    ['un inicio que no es una fecha', { inicio: 'mañana' }],
    ['un vehículo inválido', { vehiculoId: 0 }],
    ['un subsistema fuera del rango de un smallint', { subsistemaId: 32_768 }],
    ['sin subsistema', { subsistemaId: undefined }],
    ['un cliente inválido', { clienteId: -1 }],
    ['un motivo de más de 500 caracteres', { motivo: 'x'.repeat(501) }],
  ])('rechaza %s', (_caso, cambios) => {
    expect(turnoAltaSchema.safeParse({ ...base, ...cambios }).success).toBe(false);
  });
});

describe('reprogramarTurnoSchema', () => {
  it('pide un instante con offset', () => {
    expect(reprogramarTurnoSchema.safeParse({ inicio: '2030-01-07T11:00:00Z' }).success).toBe(true);
    expect(reprogramarTurnoSchema.safeParse({ inicio: '2030-01-07T11:00:00' }).success).toBe(false);
    expect(reprogramarTurnoSchema.safeParse({}).success).toBe(false);
  });
});

describe('listarTurnosQuerySchema', () => {
  it('sin filtros pagina de a 50 en orden ascendente', () => {
    expect(listarTurnosQuerySchema.parse({})).toEqual({ page: 1, pageSize: 50, orden: 'asc' });
  });

  it('convierte los ids y las páginas del query string', () => {
    const consulta = listarTurnosQuerySchema.parse({
      puestoId: '2',
      clienteId: '3',
      vehiculoId: '4',
      page: '2',
      pageSize: '100',
      desde: '2030-01-07',
      hasta: '2030-01-08',
      orden: 'desc',
    });

    expect(consulta).toEqual({
      puestoId: 2,
      clienteId: 3,
      vehiculoId: 4,
      page: 2,
      pageSize: 100,
      desde: '2030-01-07',
      hasta: '2030-01-08',
      orden: 'desc',
    });
  });

  it('separa los estados por coma', () => {
    expect(listarTurnosQuerySchema.parse({ estado: 'PRE_RESERVADO, CONFIRMADO' }).estado).toEqual([
      'PRE_RESERVADO',
      'CONFIRMADO',
    ]);
    expect(listarTurnosQuerySchema.parse({ estado: 'AUSENTE' }).estado).toEqual(['AUSENTE']);
  });

  it.each([
    ['un estado desconocido', { estado: 'PENDIENTE' }],
    ['un estado vacío', { estado: '' }],
    ['una lista con un estado desconocido', { estado: 'CONFIRMADO,OTRO' }],
    ['más de 200 por página', { pageSize: '201' }],
    ['una página 0', { page: '0' }],
    ['un orden desconocido', { orden: 'random' }],
    ['el último día antes del primero', { desde: '2030-01-08', hasta: '2030-01-07' }],
  ])('rechaza %s', (_caso, consulta) => {
    expect(listarTurnosQuerySchema.safeParse(consulta).success).toBe(false);
  });
});

describe('cancelarTurnoSchema', () => {
  it('sin cuerpo se acepta (Express 5 deja req.body sin definir) y no trae motivo', () => {
    expect(cancelarTurnoSchema.parse(undefined)).toEqual({});
    expect(cancelarTurnoSchema.parse({})).toEqual({});
  });

  it('normaliza el motivo y un campo vacío cuenta como ausente', () => {
    expect(cancelarTurnoSchema.parse({ motivo: '  Falta de personal ' })).toEqual({
      motivo: 'Falta de personal',
    });
    expect(cancelarTurnoSchema.parse({ motivo: '   ' })).toEqual({});
  });

  it('acepta hasta 300 caracteres y rechaza más', () => {
    expect(cancelarTurnoSchema.safeParse({ motivo: 'x'.repeat(300) }).success).toBe(true);
    expect(cancelarTurnoSchema.safeParse({ motivo: 'x'.repeat(301) }).success).toBe(false);
  });
});
