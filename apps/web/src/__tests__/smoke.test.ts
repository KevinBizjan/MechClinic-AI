import { describe, expect, it } from 'vitest';

describe('web: pipeline de tests', () => {
  it('ejecuta Vitest en este paquete', () => {
    expect(1 + 1).toBe(2);
  });
});
