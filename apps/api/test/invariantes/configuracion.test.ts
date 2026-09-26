import { describe, expect, it } from 'vitest';
import { errorSql, SQLSTATE } from '../db';
import { crearConfiguracion } from '../factories';

const check = (constraint: string) => ({ code: SQLSTATE.CHECK, constraint });

describe('I12: hay una sola fila de configuración', () => {
  it('acepta la fila única', async () => {
    const configuracion = await crearConfiguracion();

    expect(configuracion.id).toBe(1);
    expect(configuracion.granularidadTurnoMin).toBe(30);
    expect(configuracion.zonaHoraria).toBe('America/Argentina/Buenos_Aires');
  });

  it('rechaza una segunda fila con el mismo id', async () => {
    await crearConfiguracion();

    await expect(errorSql(crearConfiguracion())).resolves.toEqual({
      code: SQLSTATE.UNIQUE,
      constraint: 'configuracion_taller_pkey',
    });
  });

  it('rechaza cualquier id distinto de 1', async () => {
    await expect(errorSql(crearConfiguracion({ id: 2 }))).resolves.toEqual(
      check('configuracion_taller_id_check'),
    );
  });

  it.each([
    [
      'granularidad de 20 minutos',
      { granularidadTurnoMin: 20 },
      'configuracion_taller_granularidad_turno_min_check',
    ],
    [
      'anticipación negativa',
      { anticipacionMinimaMin: -1 },
      'configuracion_taller_anticipacion_minima_min_check',
    ],
    ['horizonte de 0 días', { horizonteAgendaDias: 0 }, 'configuracion_taller_horizonte_agenda_dias_check'],
    [
      'expiración de 0 horas',
      { horasExpiracionPrereserva: 0 },
      'configuracion_taller_horas_expiracion_prereserva_check',
    ],
    [
      'validez de 0 días',
      { diasValidezPresupuesto: 0 },
      'configuracion_taller_dias_validez_presupuesto_check',
    ],
    ['tarifa negativa', { tarifaHoraManoObra: '-1.00' }, 'configuracion_taller_tarifa_hora_mano_obra_check'],
  ] as const)('rechaza una %s', async (_caso, datos, constraint) => {
    await expect(errorSql(crearConfiguracion(datos))).resolves.toEqual(check(constraint));
  });

  it.each([15, 30, 60])('acepta una granularidad de %i minutos', async (granularidadTurnoMin) => {
    await expect(crearConfiguracion({ granularidadTurnoMin })).resolves.toBeDefined();
  });
});
