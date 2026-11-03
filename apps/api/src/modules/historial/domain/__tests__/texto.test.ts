import { describe, expect, it } from 'vitest';
import { cobertura, contieneTodas, normalizar, palabrasClave } from '../texto';

describe('texto del historial', () => {
  it('normaliza tildes y mayúsculas', () => {
    expect(normalizar('Distribución ÁÉÍ')).toBe('distribucion aei');
  });

  it('palabrasClave descarta vacías y cortas, y reduce el plural', () => {
    expect([...palabrasClave('Cambio de las bujías del motor')].sort()).toEqual(['bujia', 'cambio', 'motor']);
  });

  it('cobertura es la fracción de palabras requeridas presentes', () => {
    const requeridas = palabrasClave('aceite filtro service');
    expect(cobertura(requeridas, palabrasClave('Filtro de aceite'))).toBeCloseTo(2 / 3);
    expect(cobertura(new Set(), palabrasClave('Filtro de aceite'))).toBe(0);
  });

  it('contieneTodas exige cada palabra de la búsqueda, sin importar tildes', () => {
    expect(contieneTodas('Kit de distribución completo', 'distribucion kit')).toBe(true);
    expect(contieneTodas('Kit de distribución completo', 'embrague')).toBe(false);
    expect(contieneTodas('Kit de distribución completo', '   ')).toBe(false);
  });
});
