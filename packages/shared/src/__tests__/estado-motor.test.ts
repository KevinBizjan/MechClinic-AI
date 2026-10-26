import { describe, expect, it } from 'vitest';
import { estadoMotorAltaSchema, evaluarLectura } from '../estado-motor';

const VALIDO = { temperaturaRefrigeranteC: 90, presionAceiteBar: 3.5, voltajeBateriaV: 12.6, codigosObd: [] };

describe('evaluarLectura', () => {
  it.each([
    ['temperaturaRefrigeranteC', 90, true],
    ['temperaturaRefrigeranteC', 80, true], // extremo: cuenta como dentro
    ['temperaturaRefrigeranteC', 105, true], // extremo: cuenta como dentro
    ['temperaturaRefrigeranteC', 79.9, false],
    ['temperaturaRefrigeranteC', 105.1, false],
    ['presionAceiteBar', 3.5, true],
    ['presionAceiteBar', 2.5, true],
    ['presionAceiteBar', 6.0, true],
    ['presionAceiteBar', 2.4, false],
    ['presionAceiteBar', 6.1, false],
    ['voltajeBateriaV', 12.6, true],
    ['voltajeBateriaV', 12.4, true],
    ['voltajeBateriaV', 14.8, true],
    ['voltajeBateriaV', 12.3, false],
    ['voltajeBateriaV', 14.9, false],
  ] as const)('%s = %s → enRango %s', (lectura, valor, esperado) => {
    expect(evaluarLectura(lectura, valor)).toBe(esperado);
  });
});

describe('estadoMotorAltaSchema', () => {
  it('acepta una lectura completa dentro de los rangos físicos', () => {
    expect(estadoMotorAltaSchema.safeParse(VALIDO).success).toBe(true);
  });

  it('rechaza una presión de 12 bar: supera el rango físico (0-10)', () => {
    const resultado = estadoMotorAltaSchema.safeParse({ ...VALIDO, presionAceiteBar: 12 });
    expect(resultado.success).toBe(false);
  });

  it('acepta los extremos físicos', () => {
    expect(
      estadoMotorAltaSchema.safeParse({
        temperaturaRefrigeranteC: -40,
        presionAceiteBar: 0,
        voltajeBateriaV: 30,
        codigosObd: [],
      }).success,
    ).toBe(true);
  });

  it('rechaza una temperatura que no es un número entero', () => {
    expect(estadoMotorAltaSchema.safeParse({ ...VALIDO, temperaturaRefrigeranteC: 90.5 }).success).toBe(
      false,
    );
  });

  it('rechaza más de un decimal en presión o voltaje', () => {
    expect(estadoMotorAltaSchema.safeParse({ ...VALIDO, presionAceiteBar: 3.55 }).success).toBe(false);
    expect(estadoMotorAltaSchema.safeParse({ ...VALIDO, voltajeBateriaV: 12.65 }).success).toBe(false);
  });

  it('normaliza los códigos OBD a mayúsculas', () => {
    const resultado = estadoMotorAltaSchema.safeParse({ ...VALIDO, codigosObd: ['p0810'] });
    expect(resultado.success).toBe(true);
    expect(resultado.data?.codigosObd).toEqual(['P0810']);
  });

  it.each([
    ['con un dígito de más', 'P08100'],
    ['de una familia inexistente', 'X0810'],
    ['con el segundo carácter fuera de 0-3', 'P4810'],
  ])('rechaza un código OBD-II %s', (_caso, codigo) => {
    expect(estadoMotorAltaSchema.safeParse({ ...VALIDO, codigosObd: [codigo] }).success).toBe(false);
  });

  it('rechaza más de 20 códigos y códigos repetidos', () => {
    expect(
      estadoMotorAltaSchema.safeParse({ ...VALIDO, codigosObd: Array.from({ length: 21 }, () => 'P0810') })
        .success,
    ).toBe(false);
    expect(estadoMotorAltaSchema.safeParse({ ...VALIDO, codigosObd: ['P0810', 'P0810'] }).success).toBe(
      false,
    );
  });
});
