import { describe, expect, it } from 'vitest';
import { describirHoras, puedeCancelarElCliente } from '../reglas';

describe('puedeCancelarElCliente', () => {
  const inicio = '2030-01-07T15:00:00.000Z';
  const ahora = new Date('2030-01-07T12:00:00.000Z');

  it('cancela con más anticipación que el mínimo y justo en el límite', () => {
    expect(puedeCancelarElCliente(inicio, ahora, 120)).toBe(true);
    expect(puedeCancelarElCliente(inicio, ahora, 180)).toBe(true);
  });

  it('un instante después del límite ya no', () => {
    expect(puedeCancelarElCliente(inicio, new Date(ahora.getTime() + 1), 180)).toBe(false);
    expect(puedeCancelarElCliente(inicio, ahora, 240)).toBe(false);
  });

  it('un turno que ya empezó no se cancela', () => {
    expect(puedeCancelarElCliente(inicio, new Date('2030-01-07T15:30:00.000Z'), 0)).toBe(false);
  });
});

describe('describirHoras', () => {
  it('usa el singular sólo para una', () => {
    expect(describirHoras(1)).toBe('1 hora');
    expect(describirHoras(2)).toBe('2 horas');
    expect(describirHoras(24)).toBe('24 horas');
  });
});
