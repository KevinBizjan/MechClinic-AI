import { describe, expect, it } from 'vitest';
import { buscarFranjaSolapada, franjasSeSolapan, normalizarHora } from '../horarios';

const franja = (horaDesde: string, horaHasta: string) => ({ horaDesde, horaHasta });

describe('normalizarHora', () => {
  it('deja HH:MM y recorta los segundos de HH:MM:SS', () => {
    expect(normalizarHora('08:00')).toBe('08:00');
    expect(normalizarHora('08:00:00')).toBe('08:00');
    expect(normalizarHora('24:00:00')).toBe('24:00');
  });
});

describe('franjasSeSolapan (S8)', () => {
  it.each([
    ['iguales', franja('08:00', '12:00'), franja('08:00', '12:00')],
    ['una dentro de la otra', franja('08:00', '12:00'), franja('09:00', '10:00')],
    ['una contiene a la otra', franja('09:00', '10:00'), franja('08:00', '12:00')],
    ['se pisan al final', franja('08:00', '12:00'), franja('11:00', '14:00')],
    ['se pisan al principio', franja('11:00', '14:00'), franja('08:00', '12:00')],
    ['con el mismo inicio', franja('08:00', '12:00'), franja('08:00', '09:00')],
    ['con el mismo cierre', franja('08:00', '12:00'), franja('11:00', '12:00')],
  ])('se solapan si son %s', (_caso, a, b) => {
    expect(franjasSeSolapan(a, b)).toBe(true);
  });

  it.each([
    ['pegadas', franja('08:00', '12:00'), franja('12:00', '14:00')],
    ['pegadas al revés', franja('12:00', '14:00'), franja('08:00', '12:00')],
    ['separadas', franja('08:00', '12:00'), franja('14:00', '18:00')],
  ])('no se solapan si están %s', (_caso, a, b) => {
    expect(franjasSeSolapan(a, b)).toBe(false);
  });

  it('compara igual con segundos (como las devuelve la base) que sin ellos', () => {
    expect(franjasSeSolapan(franja('08:00', '12:00'), franja('11:00:00', '14:00:00'))).toBe(true);
    expect(franjasSeSolapan(franja('08:00:00', '12:00:00'), franja('12:00', '14:00'))).toBe(false);
  });

  it('una franja que llega a 24:00 se solapa con una nocturna', () => {
    expect(franjasSeSolapan(franja('20:00', '24:00'), franja('23:00', '24:00'))).toBe(true);
    expect(franjasSeSolapan(franja('20:00', '24:00'), franja('08:00', '12:00'))).toBe(false);
  });
});

describe('buscarFranjaSolapada', () => {
  const existentes = [
    { id: 1, ...franja('08:00', '12:00') },
    { id: 2, ...franja('14:00', '18:00') },
  ];

  it('devuelve la franja con la que choca', () => {
    expect(buscarFranjaSolapada(franja('11:00', '13:00'), existentes)?.id).toBe(1);
    expect(buscarFranjaSolapada(franja('17:00', '19:00'), existentes)?.id).toBe(2);
  });

  it('devuelve undefined si cabe entre las existentes', () => {
    expect(buscarFranjaSolapada(franja('12:00', '14:00'), existentes)).toBeUndefined();
    expect(buscarFranjaSolapada(franja('08:00', '09:00'), [])).toBeUndefined();
  });
});
