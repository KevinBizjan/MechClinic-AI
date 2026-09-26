import type { EstadoOT } from '@taller/shared';
import { describe, expect, it } from 'vitest';
import { errorSql, SQLSTATE } from '../db';
import { crearInspeccion, crearOt, crearVehiculo, dia } from '../factories';

const unico = (constraint: string) => ({ code: SQLSTATE.UNIQUE, constraint });
const check = (constraint: string) => ({ code: SQLSTATE.CHECK, constraint });

const ESTADOS_ABIERTOS = ['PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO'] as const;
const ESTADOS_CERRADOS = ['ENTREGADO', 'CANCELADA'] as const;

// Fechas que cada estado exige (I10) para poder probar I4 sin tropezar con otra regla.
function fechasDe(estado: EstadoOT) {
  const ingresadoEn = dia(1);
  if (estado === 'FINALIZADO') return { ingresadoEn, finalizadoEn: dia(2) };
  if (estado === 'ENTREGADO') return { ingresadoEn, finalizadoEn: dia(2), entregadoEn: dia(3) };
  return { ingresadoEn };
}

describe('I4: un vehículo tiene a lo sumo una OT abierta', () => {
  it.each(ESTADOS_ABIERTOS)('una OT %s impide abrir otra del mismo vehículo', async (estado) => {
    const vehiculo = await crearVehiculo();
    await crearOt({ vehiculoId: vehiculo.id, estado, ...fechasDe(estado) });

    await expect(errorSql(crearOt({ vehiculoId: vehiculo.id }))).resolves.toEqual(
      unico('ux_ot_vehiculo_abierta'),
    );
  });

  it.each(ESTADOS_CERRADOS)('con la OT anterior %s se puede abrir otra', async (estado) => {
    const vehiculo = await crearVehiculo();
    await crearOt({ vehiculoId: vehiculo.id, estado, ...fechasDe(estado) });

    await expect(crearOt({ vehiculoId: vehiculo.id })).resolves.toBeDefined();
  });

  it('otro vehículo puede tener su propia OT abierta', async () => {
    await crearOt();

    await expect(crearOt()).resolves.toBeDefined();
  });

  it('con dos aperturas concurrentes del mismo vehículo falla exactamente una', async () => {
    const vehiculo = await crearVehiculo();
    const resultados = await Promise.allSettled([
      crearOt({ vehiculoId: vehiculo.id }),
      crearOt({ vehiculoId: vehiculo.id }),
    ]);

    expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.filter((r) => r.status === 'rejected')).toHaveLength(1);
  });
});

describe('I9: el kilometraje no es negativo', () => {
  it('rechaza un kilometraje negativo y acepta cero', async () => {
    await expect(errorSql(crearOt({ kmIngreso: -1 }))).resolves.toEqual(
      check('ordenes_trabajo_km_ingreso_check'),
    );
    await expect(crearOt({ kmIngreso: 0 })).resolves.toBeDefined();
  });
});

describe('I10: los estados terminales de la OT tienen su fecha, en orden cronológico', () => {
  it('rechaza una OT FINALIZADO sin fecha de finalización', async () => {
    await expect(errorSql(crearOt({ estado: 'FINALIZADO' }))).resolves.toEqual(check('ck_ot_finalizada'));
  });

  it('rechaza una OT ENTREGADO sin fecha de entrega', async () => {
    await expect(
      errorSql(crearOt({ estado: 'ENTREGADO', ingresadoEn: dia(1), finalizadoEn: dia(2) })),
    ).resolves.toEqual(check('ck_ot_entregada'));
  });

  it('rechaza una OT ENTREGADO que nunca se finalizó', async () => {
    await expect(
      errorSql(crearOt({ estado: 'ENTREGADO', ingresadoEn: dia(1), entregadoEn: dia(3) })),
    ).resolves.toEqual(check('ck_ot_finalizada'));
  });

  it('rechaza una finalización anterior al ingreso', async () => {
    await expect(errorSql(crearOt({ ingresadoEn: dia(5), finalizadoEn: dia(4) }))).resolves.toEqual(
      check('ck_ot_cronologia'),
    );
  });

  it('rechaza una entrega anterior a la finalización', async () => {
    await expect(
      errorSql(crearOt({ ingresadoEn: dia(1), finalizadoEn: dia(4), entregadoEn: dia(3) })),
    ).resolves.toEqual(check('ck_ot_cronologia'));
  });

  it('acepta la secuencia completa, incluso con fechas iguales', async () => {
    await expect(crearOt({ estado: 'ENTREGADO', ...fechasDe('ENTREGADO') })).resolves.toBeDefined();
    await expect(
      crearOt({ estado: 'ENTREGADO', ingresadoEn: dia(1), finalizadoEn: dia(1), entregadoEn: dia(1) }),
    ).resolves.toBeDefined();
  });
});

describe('I13: una OT tiene a lo sumo una inspección y sus lecturas son válidas', () => {
  it('rechaza una segunda inspección de la misma OT', async () => {
    const ot = await crearOt();
    await crearInspeccion({ otId: ot.id });

    await expect(errorSql(crearInspeccion({ otId: ot.id }))).resolves.toEqual(
      unico('ot_inspecciones_ingreso_ot_id_key'),
    );
  });

  it.each([
    [
      'temperatura',
      'temperaturaRefrigeranteC',
      'ot_inspecciones_ingreso_temperatura_refrigerante_c_check',
      [-41, 151],
      [-40, 150],
    ],
    [
      'presión de aceite',
      'presionAceiteBar',
      'ot_inspecciones_ingreso_presion_aceite_bar_check',
      ['-0.1', '10.1'],
      ['0.0', '10.0'],
    ],
    [
      'voltaje',
      'voltajeBateriaV',
      'ot_inspecciones_ingreso_voltaje_bateria_v_check',
      ['-0.1', '30.1'],
      ['0.0', '30.0'],
    ],
  ] as const)(
    'rechaza una %s fuera de rango y acepta los extremos',
    async (_lectura, columna, constraint, fuera, dentro) => {
      for (const valor of fuera) {
        await expect(errorSql(crearInspeccion({ [columna]: valor }))).resolves.toEqual(check(constraint));
      }
      for (const valor of dentro) {
        await expect(crearInspeccion({ [columna]: valor })).resolves.toBeDefined();
      }
    },
  );

  it.each([
    ['en minúsculas', ['p0810']],
    ['con un dígito de más', ['P08100']],
    ['de una familia inexistente', ['X0810']],
    ['con el segundo carácter fuera de 0-3', ['P4810']],
    ['vacío', ['']],
    ['con espacios', [' P0810']],
    ['en una lista de más de 20', Array.from({ length: 21 }, () => 'P0810')],
  ])('rechaza un código OBD-II %s', async (_caso, codigosObd) => {
    await expect(errorSql(crearInspeccion({ codigosObd }))).resolves.toEqual(
      check('ck_inspeccion_codigos_obd'),
    );
  });

  it.each([
    ['sin fallas', []],
    ['con un código', ['P0810']],
    ['con varios', ['P0810', 'P0300', 'C1234', 'B2000', 'U3FFF']],
    ['con exactamente 20', Array.from({ length: 20 }, () => 'P0810')],
  ])('acepta una lista de códigos %s', async (_caso, codigosObd) => {
    await expect(crearInspeccion({ codigosObd })).resolves.toBeDefined();
  });
});
