import { describe, expect, it } from 'vitest';
import {
  anioSchema,
  buscarPorPatenteQuerySchema,
  patenteSchema,
  transferenciaSchema,
  vehiculoAltaSchema,
  vehiculoEdicionSchema,
  vinSchema,
} from '../index';

describe('patenteSchema', () => {
  it('normaliza guiones, espacios y minúsculas al mismo valor', () => {
    expect(patenteSchema.parse('ABC-123')).toBe('ABC123');
    expect(patenteSchema.parse('abc 123')).toBe('ABC123');
    expect(patenteSchema.parse('ABC123')).toBe('ABC123');
  });

  it('acepta el formato Mercosur', () => {
    expect(patenteSchema.parse('ab123cd')).toBe('AB123CD');
  });

  it('rechaza algo que no matchea ningún formato', () => {
    expect(patenteSchema.safeParse('A1').success).toBe(false);
    expect(patenteSchema.safeParse('ABCD123').success).toBe(false);
  });
});

describe('vinSchema', () => {
  it('pasa a mayúsculas y quita espacios', () => {
    expect(vinSchema.parse(' 1hgcm82633a1 23456 ')).toBe('1HGCM82633A123456');
  });

  it('rechaza menos de 8 o más de 17 caracteres', () => {
    expect(vinSchema.safeParse('ABC123').success).toBe(false);
    expect(vinSchema.safeParse('A'.repeat(18)).success).toBe(false);
  });
});

describe('anioSchema', () => {
  const anioActual = new Date().getFullYear();

  it('rechaza años anteriores a 1950', () => {
    expect(anioSchema.safeParse(1949).success).toBe(false);
    expect(anioSchema.safeParse(1950).success).toBe(true);
  });

  it('acepta hasta el año que viene y rechaza más', () => {
    expect(anioSchema.safeParse(anioActual + 1).success).toBe(true);
    expect(anioSchema.safeParse(anioActual + 2).success).toBe(false);
  });
});

describe('vehiculoAltaSchema', () => {
  it('normaliza la patente y acepta clienteId (alta en mostrador)', () => {
    const datos = {
      clienteId: 7,
      patente: 'abc 123',
      marca: 'Ford',
      modelo: 'Fiesta',
      anio: 2020,
    };
    expect(vehiculoAltaSchema.parse(datos)).toMatchObject({ clienteId: 7, patente: 'ABC123' });
  });

  it('clienteId es opcional: el autoservicio (V-6) no lo manda, lo resuelve el servicio con el actor', () => {
    const vehiculo = vehiculoAltaSchema.parse({
      patente: 'ABC123',
      marca: 'Ford',
      modelo: 'Fiesta',
      anio: 2020,
    });
    expect(vehiculo.clienteId).toBeUndefined();
  });

  it('un VIN o número de motor vacíos (como manda un formulario sin tocar) valen igual que ausentes', () => {
    const vehiculo = vehiculoAltaSchema.parse({
      clienteId: 7,
      patente: 'ABC123',
      vin: '',
      nroMotor: '  ',
      marca: 'Ford',
      modelo: 'Fiesta',
      anio: 2020,
    });
    expect(vehiculo.vin).toBeUndefined();
    expect(vehiculo.nroMotor).toBeUndefined();
  });
});

describe('vehiculoEdicionSchema', () => {
  it('acepta cambios parciales sin clienteId (la titularidad se transfiere aparte)', () => {
    expect(vehiculoEdicionSchema.parse({ marca: 'Chevrolet' })).toEqual({ marca: 'Chevrolet' });
  });
});

describe('transferenciaSchema', () => {
  it('exige clienteId y una fecha ISO', () => {
    expect(transferenciaSchema.parse({ clienteId: 3, desde: '2026-01-15' })).toEqual({
      clienteId: 3,
      desde: '2026-01-15',
    });
    expect(transferenciaSchema.safeParse({ clienteId: 3, desde: '15/01/2026' }).success).toBe(false);
  });
});

describe('buscarPorPatenteQuerySchema', () => {
  it('normaliza la patente de la query', () => {
    expect(buscarPorPatenteQuerySchema.parse({ patente: 'abc 123' })).toEqual({ patente: 'ABC123' });
  });
});
