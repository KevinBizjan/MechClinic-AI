import { describe, expect, it } from 'vitest';
import { estadosOtDisponibles } from '../index';

describe('web: pipeline de tests', () => {
  it('ejecuta Vitest en este paquete', () => {
    expect(1 + 1).toBe(2);
  });

  it('resuelve @taller/shared desde el workspace', () => {
    expect(estadosOtDisponibles).toContain('EN_REPARACION');
  });
});
