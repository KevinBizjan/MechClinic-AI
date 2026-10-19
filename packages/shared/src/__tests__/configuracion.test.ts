import { describe, expect, it } from 'vitest';
import { configuracionEdicionSchema, montoSchema, zonaHorariaSchema } from '../index';

describe('montoSchema', () => {
  it.each(['0', '24000', '24000.5', '24000.50', '999999999999.99'])('acepta %s', (monto) => {
    expect(montoSchema.safeParse(monto).success).toBe(true);
  });

  it.each(['', '-1', '1,5', '1.234', '.5', '1e3', 'abc', '1000000000000'])('rechaza %j', (monto) => {
    expect(montoSchema.safeParse(monto).success).toBe(false);
  });

  it('nunca acepta un number: el dinero viaja como string', () => {
    expect(montoSchema.safeParse(24000).success).toBe(false);
  });
});

describe('zonaHorariaSchema', () => {
  it('acepta una zona IANA', () => {
    expect(zonaHorariaSchema.safeParse('America/Argentina/Buenos_Aires').success).toBe(true);
    expect(zonaHorariaSchema.safeParse('UTC').success).toBe(true);
  });

  it.each(['', 'Buenos Aires', 'Mars/Olympus', '+03:00', '-03:00'])('rechaza %j', (zona) => {
    expect(zonaHorariaSchema.safeParse(zona).success).toBe(false);
  });
});

describe('configuracionEdicionSchema', () => {
  it('acepta cambios parciales', () => {
    expect(configuracionEdicionSchema.parse({ tarifaHoraManoObra: '26500.5' })).toEqual({
      tarifaHoraManoObra: '26500.5',
    });
  });

  it('acepta todos los campos', () => {
    const completo = {
      nombreTaller: ' Taller Sur ',
      telefonoContacto: '+54 11 5555-0100',
      zonaHoraria: 'America/Argentina/Buenos_Aires',
      granularidadTurnoMin: 15,
      anticipacionMinimaMin: 0,
      horizonteAgendaDias: 60,
      horasExpiracionPrereserva: 48,
      diasValidezPresupuesto: 10,
      tarifaHoraManoObra: '30000.00',
    };
    expect(configuracionEdicionSchema.parse(completo)).toEqual({ ...completo, nombreTaller: 'Taller Sur' });
  });

  it('rechaza un cuerpo vacío', () => {
    expect(configuracionEdicionSchema.safeParse({}).success).toBe(false);
  });

  it.each([
    ['una granularidad que no es 15, 30 ni 60', { granularidadTurnoMin: 20 }],
    ['una anticipación negativa', { anticipacionMinimaMin: -1 }],
    ['una anticipación con decimales', { anticipacionMinimaMin: 1.5 }],
    ['un horizonte de 0 días', { horizonteAgendaDias: 0 }],
    ['un horizonte de más de un año', { horizonteAgendaDias: 366 }],
    ['0 horas de vencimiento de la pre-reserva', { horasExpiracionPrereserva: 0 }],
    ['0 días de validez del presupuesto', { diasValidezPresupuesto: 0 }],
    ['una tarifa como número', { tarifaHoraManoObra: 24000 }],
    ['una tarifa negativa', { tarifaHoraManoObra: '-5.00' }],
    ['una zona horaria inexistente', { zonaHoraria: 'Mars/Olympus' }],
    ['un nombre vacío', { nombreTaller: '   ' }],
    ['un teléfono con letras', { telefonoContacto: 'llamar al taller' }],
  ])('rechaza %s', (_caso, cambios) => {
    expect(configuracionEdicionSchema.safeParse(cambios).success).toBe(false);
  });
});
