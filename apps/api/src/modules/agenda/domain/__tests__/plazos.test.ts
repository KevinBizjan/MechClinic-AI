import { describe, expect, it } from 'vitest';
import { clientePuedeCancelar, turnoYaComenzo, vencimientoDePreReserva } from '../plazos';

const instante = (iso: string) => new Date(iso);
const INICIO = instante('2030-01-07T15:00:00Z');

describe('clientePuedeCancelar (decisión #6)', () => {
  it('cancela con más anticipación que el mínimo', () => {
    expect(clientePuedeCancelar(INICIO, instante('2030-01-07T10:00:00Z'), 120)).toBe(true);
    expect(clientePuedeCancelar(INICIO, instante('2030-01-01T00:00:00Z'), 120)).toBe(true);
  });

  it('justo en el límite todavía cancela', () => {
    expect(clientePuedeCancelar(INICIO, instante('2030-01-07T13:00:00Z'), 120)).toBe(true);
  });

  it('un milisegundo después del límite ya no', () => {
    expect(clientePuedeCancelar(INICIO, instante('2030-01-07T13:00:00.001Z'), 120)).toBe(false);
  });

  it('ya empezado el turno no cancela', () => {
    expect(clientePuedeCancelar(INICIO, instante('2030-01-07T15:30:00Z'), 120)).toBe(false);
  });

  it('sin anticipación mínima cancela hasta la hora de inicio', () => {
    expect(clientePuedeCancelar(INICIO, instante('2030-01-07T15:00:00Z'), 0)).toBe(true);
    expect(clientePuedeCancelar(INICIO, instante('2030-01-07T15:00:00.001Z'), 0)).toBe(false);
  });
});

describe('vencimientoDePreReserva', () => {
  it('suma las horas de expiración al instante de la reserva', () => {
    expect(vencimientoDePreReserva(instante('2030-01-04T12:00:00Z'), 24).toISOString()).toBe(
      '2030-01-05T12:00:00.000Z',
    );
    expect(vencimientoDePreReserva(instante('2030-01-04T12:00:00Z'), 2).toISOString()).toBe(
      '2030-01-04T14:00:00.000Z',
    );
  });
});

describe('turnoYaComenzo', () => {
  it('antes del inicio no, desde el inicio sí', () => {
    expect(turnoYaComenzo(INICIO, instante('2030-01-07T14:59:59.999Z'))).toBe(false);
    expect(turnoYaComenzo(INICIO, instante('2030-01-07T15:00:00Z'))).toBe(true);
    expect(turnoYaComenzo(INICIO, instante('2030-01-07T18:00:00Z'))).toBe(true);
  });
});
