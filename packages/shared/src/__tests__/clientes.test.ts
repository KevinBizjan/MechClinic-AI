import { describe, expect, it } from 'vitest';
import {
  clienteAltaSchema,
  clienteEdicionSchema,
  cuitSchema,
  dniSchema,
  documentoSchema,
  listarClientesQuerySchema,
  nombrePersonaSchema,
  pasaporteSchema,
  telefonoSchema,
} from '../index';

describe('dniSchema', () => {
  it('quita puntos y espacios', () => {
    expect(dniSchema.parse('30.123.456')).toBe('30123456');
    expect(dniSchema.parse(' 30123456 ')).toBe('30123456');
  });

  it('acepta 7 u 8 dígitos y rechaza el resto', () => {
    expect(dniSchema.safeParse('1234567').success).toBe(true);
    expect(dniSchema.safeParse('12345678').success).toBe(true);
    expect(dniSchema.safeParse('123456').success).toBe(false);
    expect(dniSchema.safeParse('123456789').success).toBe(false);
    expect(dniSchema.safeParse('12A45678').success).toBe(false);
  });
});

describe('telefonoSchema', () => {
  it('quita espacios, guiones y paréntesis, y admite un + inicial', () => {
    expect(telefonoSchema.parse('(011) 4555-1234')).toBe('01145551234');
    expect(telefonoSchema.parse('+54 9 11 4555 1234')).toBe('+5491145551234');
  });

  it('rechaza menos de 8 o más de 15 dígitos', () => {
    expect(telefonoSchema.safeParse('1234567').success).toBe(false);
    expect(telefonoSchema.safeParse('1234567890123456').success).toBe(false);
  });
});

describe('nombrePersonaSchema', () => {
  it('recorta espacios y rechaza vacío', () => {
    const schema = nombrePersonaSchema('el nombre');
    expect(schema.parse('  Ana  ')).toBe('Ana');
    expect(schema.safeParse('   ').success).toBe(false);
    expect(schema.safeParse('').error?.issues[0]?.message).toBe('Ingresá el nombre.');
  });
});

describe('cuitSchema', () => {
  it('quita puntos, guiones y espacios, y valida el dígito verificador', () => {
    expect(cuitSchema.parse('20-12345678-6')).toBe('20123456786');
    expect(cuitSchema.parse('20 12345678 6')).toBe('20123456786');
  });

  it('rechaza un dígito verificador incorrecto', () => {
    expect(cuitSchema.safeParse('20-12345678-7').success).toBe(false);
  });

  it('rechaza algo que no sean 11 números', () => {
    expect(cuitSchema.safeParse('123').success).toBe(false);
    expect(cuitSchema.safeParse('2012345678A').success).toBe(false);
  });
});

describe('pasaporteSchema', () => {
  it('pasa a mayúsculas y quita espacios', () => {
    expect(pasaporteSchema.parse(' aaa123456 ')).toBe('AAA123456');
  });

  it('rechaza menos de 6 o más de 13 caracteres', () => {
    expect(pasaporteSchema.safeParse('AB12').success).toBe(false);
    expect(pasaporteSchema.safeParse('A'.repeat(14)).success).toBe(false);
  });
});

describe('documentoSchema', () => {
  it('valida nroDocumento con el schema del tipoDocumento', () => {
    expect(documentoSchema.parse({ tipoDocumento: 'DNI', nroDocumento: '30.123.456' })).toEqual({
      tipoDocumento: 'DNI',
      nroDocumento: '30123456',
    });
    expect(documentoSchema.safeParse({ tipoDocumento: 'CUIT', nroDocumento: '30123456' }).success).toBe(
      false,
    );
  });
});

describe('clienteAltaSchema', () => {
  it('normaliza el documento según el tipo', () => {
    const cliente = clienteAltaSchema.parse({
      nombre: 'Ana',
      apellido: 'Gómez',
      tipoDocumento: 'DNI',
      nroDocumento: '30.123.456',
      telefono: '1155551234',
    });
    expect(cliente.nroDocumento).toBe('30123456');
  });

  it('acepta persona jurídica sin apellido, con CUIT', () => {
    const cliente = clienteAltaSchema.parse({
      nombre: 'Taller SRL',
      tipoDocumento: 'CUIT',
      nroDocumento: '20-12345678-6',
      telefono: '1155551234',
    });
    expect(cliente.apellido).toBeUndefined();
    expect(cliente.nroDocumento).toBe('20123456786');
  });

  it('un apellido o email vacíos (como manda un formulario sin tocar) valen igual que ausentes', () => {
    const cliente = clienteAltaSchema.parse({
      nombre: 'Taller SRL',
      apellido: '',
      tipoDocumento: 'CUIT',
      nroDocumento: '20-12345678-6',
      telefono: '1155551234',
      email: '  ',
    });
    expect(cliente.apellido).toBeUndefined();
    expect(cliente.email).toBeUndefined();
  });

  it('rechaza un documento que no corresponde al tipo', () => {
    const resultado = clienteAltaSchema.safeParse({
      nombre: 'Ana',
      tipoDocumento: 'DNI',
      nroDocumento: '20-12345678-6',
      telefono: '1155551234',
    });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.path).toEqual(['nroDocumento']);
  });
});

describe('clienteEdicionSchema', () => {
  it('acepta cambios parciales sin documento', () => {
    expect(clienteEdicionSchema.parse({ telefono: '1155559999' })).toEqual({ telefono: '1155559999' });
  });

  it('normaliza el documento si se manda completo', () => {
    expect(clienteEdicionSchema.parse({ tipoDocumento: 'DNI', nroDocumento: '30.123.456' })).toEqual({
      tipoDocumento: 'DNI',
      nroDocumento: '30123456',
    });
  });

  it('rechaza el tipo de documento sin el número (o viceversa)', () => {
    const resultado = clienteEdicionSchema.safeParse({ tipoDocumento: 'DNI' });
    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues[0]?.message).toBe(
      'Para cambiar el documento, enviá el tipo y el número juntos.',
    );
  });
});

describe('listarClientesQuerySchema', () => {
  it('pagina de a 20 por defecto y recorta q', () => {
    expect(listarClientesQuerySchema.parse({ q: ' 30123456 ' })).toEqual({
      page: 1,
      pageSize: 20,
      q: '30123456',
    });
  });
});
