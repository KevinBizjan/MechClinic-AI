import { describe, expect, it } from 'vitest';

describe('shared: pipeline de tests', () => {
  it('ejecuta Vitest en este paquete', () => {
    expect(1 + 1).toBe(2);
  });
});
