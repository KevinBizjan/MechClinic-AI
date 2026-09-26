import { describe, expect, it } from 'vitest';
import {
  cambiarPasswordSchema,
  dniSchema,
  emailSchema,
  loginSchema,
  passwordNuevaSchema,
  registroSchema,
  telefonoSchema,
} from '../index';

describe('emailSchema', () => {
  it('normaliza espacios y mayúsculas', () => {
    expect(emailSchema.parse('  Marcos.Ledesma@Correo.AR ')).toBe('marcos.ledesma@correo.ar');
  });

  it.each(['', 'sin-arroba', 'a@b', 'dos@@correo.ar'])('rechaza %j', (valor) => {
    expect(emailSchema.safeParse(valor).success).toBe(false);
  });
});

describe('dniSchema', () => {
  it.each([
    ['33.482.910', '33482910'],
    ['33 482 910', '33482910'],
    ['1234567', '1234567'],
  ])('normaliza %j a %j', (entrada, esperado) => {
    expect(dniSchema.parse(entrada)).toBe(esperado);
  });

  it.each(['123456', '123456789', '3348291A', ''])('rechaza %j', (valor) => {
    expect(dniSchema.safeParse(valor).success).toBe(false);
  });
});

describe('telefonoSchema', () => {
  it.each([
    ['11 5555-0142', '1155550142'],
    ['(011) 5555 0142', '01155550142'],
    ['+54 9 11 5555-0142', '+5491155550142'],
  ])('normaliza %j a %j', (entrada, esperado) => {
    expect(telefonoSchema.parse(entrada)).toBe(esperado);
  });

  it.each(['1234567', '+54 abc 1234', '1234567890123456'])('rechaza %j', (valor) => {
    expect(telefonoSchema.safeParse(valor).success).toBe(false);
  });
});

describe('passwordNuevaSchema', () => {
  it('exige al menos 8 caracteres', () => {
    expect(passwordNuevaSchema.safeParse('1234567').success).toBe(false);
    expect(passwordNuevaSchema.safeParse('12345678').success).toBe(true);
  });

  it('acepta hasta 72 bytes y rechaza más, contando los caracteres multibyte', () => {
    expect(passwordNuevaSchema.safeParse('a'.repeat(72)).success).toBe(true);
    expect(passwordNuevaSchema.safeParse('a'.repeat(73)).success).toBe(false);
    // 37 "ñ" son 74 bytes en UTF-8 aunque sean 37 caracteres.
    expect(passwordNuevaSchema.safeParse('ñ'.repeat(37)).success).toBe(false);
  });
});

describe('loginSchema', () => {
  it('normaliza el email y no valida el largo de la contraseña', () => {
    expect(loginSchema.parse({ email: ' Admin@Taller.Local', password: 'x' })).toEqual({
      email: 'admin@taller.local',
      password: 'x',
    });
  });

  it('rechaza una contraseña vacía', () => {
    expect(loginSchema.safeParse({ email: 'a@b.ar', password: '' }).success).toBe(false);
  });
});

describe('registroSchema', () => {
  const valido = {
    nombre: '  Marcos ',
    apellido: 'Ledesma',
    nroDocumento: '33.482.910',
    telefono: '11 5555-0142',
    email: 'Marcos@Correo.ar',
    password: 'una-clave-segura',
  };

  it('normaliza todos los campos', () => {
    expect(registroSchema.parse(valido)).toEqual({
      nombre: 'Marcos',
      apellido: 'Ledesma',
      nroDocumento: '33482910',
      telefono: '1155550142',
      email: 'marcos@correo.ar',
      password: 'una-clave-segura',
    });
  });

  it('exige nombre y apellido no vacíos', () => {
    const resultado = registroSchema.safeParse({ ...valido, nombre: '   ', apellido: '' });
    expect(resultado.error?.issues.map((issue) => issue.path.join('.'))).toEqual(['nombre', 'apellido']);
  });
});

describe('cambiarPasswordSchema', () => {
  it('exige que la nueva sea distinta de la actual', () => {
    const resultado = cambiarPasswordSchema.safeParse({
      passwordActual: 'misma-clave',
      passwordNueva: 'misma-clave',
    });
    expect(resultado.error?.issues).toEqual([
      expect.objectContaining({ path: ['passwordNueva'], message: 'Tiene que ser distinta de la actual.' }),
    ]);
  });

  it('aplica la política de contraseñas sólo a la nueva', () => {
    expect(cambiarPasswordSchema.safeParse({ passwordActual: 'x', passwordNueva: '12345678' }).success).toBe(
      true,
    );
    expect(cambiarPasswordSchema.safeParse({ passwordActual: 'x', passwordNueva: 'corta' }).success).toBe(
      false,
    );
  });
});
