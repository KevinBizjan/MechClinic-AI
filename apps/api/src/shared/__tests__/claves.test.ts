import { describe, expect, it } from 'vitest';
import { hashClave, verificarClave } from '../claves';

describe('claves', () => {
  it('hashea con bcrypt costo 12 y verifica', async () => {
    const hash = await hashClave('una-clave-segura');
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await verificarClave('una-clave-segura', hash)).toBe(true);
    expect(await verificarClave('otra-clave', hash)).toBe(false);
  });

  it('sin hash (email inexistente) devuelve false después de correr bcrypt igual', async () => {
    expect(await verificarClave('cualquiera', null)).toBe(false);
  });
});
