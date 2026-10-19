import { describe, expect, it } from 'vitest';
import {
  ALCANCE_TODOS,
  aBloqueoDeLaApi,
  aParametrosDeLaApi,
  aPuestoDeLaApi,
  type BloqueoForm,
  franjaFormSchema,
  parametrosDesdeConfiguracion,
  parametrosFormSchema,
  puestoFormSchema,
} from '../esquemas';

const bloqueoBase: BloqueoForm = {
  desde: '2030-09-17',
  hasta: '2030-09-17',
  alcance: ALCANCE_TODOS,
  motivo: ' Mantenimiento ',
  porHoras: false,
  horaDesde: '08:00',
  horaHasta: '10:00',
};

describe('puestoFormSchema y aPuestoDeLaApi', () => {
  it('normaliza el código y deja el orden vacío como "al final"', () => {
    const valores = puestoFormSchema.parse({ codigo: ' box2 ', nombre: ' Box 2 ', tipo: 'BOX', orden: '' });

    expect(aPuestoDeLaApi(valores)).toEqual({ codigo: 'BOX2', nombre: 'Box 2', tipo: 'BOX' });
  });

  it('convierte el orden a número', () => {
    const valores = puestoFormSchema.parse({
      codigo: 'E1',
      nombre: 'Elevador 1',
      tipo: 'ELEVADOR',
      orden: '3',
    });

    expect(aPuestoDeLaApi(valores).orden).toBe(3);
  });

  it.each(['abc', '-1', '1.5', '123456', '32768'])('rechaza el orden %j', (orden) => {
    expect(puestoFormSchema.safeParse({ codigo: 'E1', nombre: 'X', tipo: 'BOX', orden }).success).toBe(false);
  });
});

describe('franjaFormSchema', () => {
  it('acepta una franja y rechaza un cierre que no es posterior a la apertura', () => {
    expect(franjaFormSchema.safeParse({ horaDesde: '08:00', horaHasta: '12:00' }).success).toBe(true);
    expect(franjaFormSchema.safeParse({ horaDesde: '12:00', horaHasta: '12:00' }).success).toBe(false);
    expect(franjaFormSchema.safeParse({ horaDesde: '12:00', horaHasta: '08:00' }).success).toBe(false);
  });

  it('acepta 24:00 sólo como cierre', () => {
    expect(franjaFormSchema.safeParse({ horaDesde: '20:00', horaHasta: '24:00' }).success).toBe(true);
    expect(franjaFormSchema.safeParse({ horaDesde: '24:00', horaHasta: '24:00' }).success).toBe(false);
  });
});

describe('aBloqueoDeLaApi', () => {
  it('días enteros para todo el taller: manda las fechas, sin instantes', () => {
    expect(aBloqueoDeLaApi(bloqueoBase)).toEqual({
      puestoId: null,
      motivo: 'Mantenimiento',
      desde: '2030-09-17',
      hasta: '2030-09-17',
    });
  });

  it('un puesto elegido va como número', () => {
    expect(aBloqueoDeLaApi({ ...bloqueoBase, alcance: '5' })?.puestoId).toBe(5);
  });

  it('sólo unas horas: manda los instantes calculados en la hora del taller (UTC−3)', () => {
    expect(aBloqueoDeLaApi({ ...bloqueoBase, porHoras: true })).toEqual({
      puestoId: null,
      motivo: 'Mantenimiento',
      inicio: '2030-09-17T11:00:00.000Z',
      fin: '2030-09-17T13:00:00.000Z',
    });
  });

  it('sin motivo no hay alta, pero la vista previa usa uno provisorio', () => {
    const sinMotivo = { ...bloqueoBase, motivo: '   ' };

    expect(aBloqueoDeLaApi(sinMotivo)).toBeNull();
    expect(aBloqueoDeLaApi(sinMotivo, { vistaPrevia: true })?.motivo).toBe('Vista previa');
  });

  it.each([
    ['fechas incompletas', { desde: '' }],
    ['un último día anterior al primero', { hasta: '2030-09-16' }],
    ['horas en más de un día', { porHoras: true, hasta: '2030-09-18' }],
    ['una hora de cierre anterior a la de inicio', { porHoras: true, horaHasta: '07:00' }],
    ['una hora vacía', { porHoras: true, horaDesde: '' }],
  ])('devuelve null con %s', (_caso, cambios) => {
    expect(aBloqueoDeLaApi({ ...bloqueoBase, ...cambios })).toBeNull();
  });
});

describe('parámetros del taller', () => {
  const configuracion = {
    nombreTaller: 'Taller Sur',
    telefonoContacto: '+54 11 5555-0100',
    zonaHoraria: 'America/Argentina/Buenos_Aires',
    granularidadTurnoMin: 30,
    anticipacionMinimaMin: 120,
    horizonteAgendaDias: 30,
    horasExpiracionPrereserva: 24,
    diasValidezPresupuesto: 7,
    tarifaHoraManoObra: '24000.00',
    actualizadoEn: '2030-01-01T12:00:00Z',
  };

  it('los valores de la configuración pasan sus propias reglas', () => {
    expect(parametrosFormSchema.safeParse(parametrosDesdeConfiguracion(configuracion)).success).toBe(true);
  });

  it('los números viajan como texto en el formulario y la zona no se edita', () => {
    const valores = parametrosDesdeConfiguracion(configuracion);

    expect(valores.horizonteAgendaDias).toBe('30');
    expect('zonaHoraria' in valores).toBe(false);
  });

  it.each([
    ['un horizonte de 0 días', { horizonteAgendaDias: '0' }, 'El horizonte no puede ser menor a 1.'],
    [
      'una granularidad que no es 15, 30 ni 60',
      { granularidadTurnoMin: '20' },
      'La granularidad tiene que ser',
    ],
    ['un número con letras', { anticipacionMinimaMin: 'dos' }, 'Ingresá un número entero.'],
    ['una tarifa con coma', { tarifaHoraManoObra: '12,5' }, 'Ingresá un monto válido'],
  ])('rechaza %s con el mensaje de la API', (_caso, cambios, mensaje) => {
    const resultado = parametrosFormSchema.safeParse({
      ...parametrosDesdeConfiguracion(configuracion),
      ...cambios,
    });

    expect(resultado.success).toBe(false);
    expect(resultado.error?.issues.map((issue) => issue.message).join(' ')).toContain(mensaje);
  });

  it('aParametrosDeLaApi manda sólo lo modificado y convierte los números', () => {
    const valores = {
      ...parametrosDesdeConfiguracion(configuracion),
      horizonteAgendaDias: '45',
      nombreTaller: 'Taller Norte',
    };

    expect(aParametrosDeLaApi(valores, { horizonteAgendaDias: true })).toEqual({ horizonteAgendaDias: 45 });
    expect(aParametrosDeLaApi(valores, { nombreTaller: true, horizonteAgendaDias: true })).toEqual({
      nombreTaller: 'Taller Norte',
      horizonteAgendaDias: 45,
    });
    expect(aParametrosDeLaApi(valores, {})).toEqual({});
  });
});
