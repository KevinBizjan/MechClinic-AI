import { describe, expect, it } from 'vitest';
import { generarPasswordTemporal, hashClave, verificarClave } from '../claves';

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

describe('generarPasswordTemporal', () => {
  it('genera 12 caracteres sin los que se confunden (0/O/o, 1/l/I)', () => {
    for (let i = 0; i < 200; i++) {
      const clave = generarPasswordTemporal();
      expect(clave).toMatch(/^[A-Za-z2-9]{12}$/);
      expect(clave).not.toMatch(/[0OoIl1]/);
    }
  });

  it('no repite contraseñas', () => {
    const claves = new Set(Array.from({ length: 200 }, generarPasswordTemporal));
    expect(claves.size).toBe(200);
  });
});
