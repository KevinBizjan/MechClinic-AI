import { describe, expect, it } from 'vitest';
import { contieneMontoOPrecio } from '../filtro-salida';

describe('contieneMontoOPrecio', () => {
  it.each([
    'Te va a salir unos $15.000 el cambio de pastillas',
    'Son 15000 pesos aproximadamente',
    'El precio depende del repuesto',
    'Los precios varían según el modelo',
  ])('detecta un monto o precio en: %s', (mensaje) => {
    expect(contieneMontoOPrecio(mensaje)).toBe(true);
  });

  it.each([
    'Contame desde cuándo pasa eso',
    'Puede ser el disco de freno o las pastillas',
    '¿El ruido aparece siempre o sólo a veces?',
  ])('no da falso positivo en: %s', (mensaje) => {
    expect(contieneMontoOPrecio(mensaje)).toBe(false);
  });
});
