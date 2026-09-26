import { describe, expect, it } from 'vitest';
import { errorSql, SQLSTATE } from '../db';
import { crearCliente, crearTitularidad, crearUsuario, crearVehiculo } from '../factories';

const SOLAPE = { code: SQLSTATE.EXCLUSION, constraint: 'ex_titularidad_sin_solape' };
const unico = (constraint: string) => ({ code: SQLSTATE.UNIQUE, constraint });
const check = (constraint: string) => ({ code: SQLSTATE.CHECK, constraint });

describe('I2: un vehículo tiene a lo sumo un titular en cada fecha', () => {
  it('rechaza una titularidad que se solapa con otra', async () => {
    const vehiculo = await crearVehiculo();
    await crearTitularidad({ vehiculoId: vehiculo.id, desde: '2030-01-01', hasta: '2030-06-01' });

    await expect(
      errorSql(crearTitularidad({ vehiculoId: vehiculo.id, desde: '2030-03-01', hasta: '2030-09-01' })),
    ).resolves.toEqual(SOLAPE);
  });

  it('rechaza un segundo titular vigente', async () => {
    const vehiculo = await crearVehiculo();
    await crearTitularidad({ vehiculoId: vehiculo.id, desde: '2030-01-01' });

    await expect(
      errorSql(crearTitularidad({ vehiculoId: vehiculo.id, desde: '2031-01-01' })),
    ).resolves.toEqual(SOLAPE);
  });

  it('acepta que el nuevo titular empiece el día que termina el anterior', async () => {
    const vehiculo = await crearVehiculo();
    await crearTitularidad({ vehiculoId: vehiculo.id, desde: '2030-01-01', hasta: '2030-06-01' });

    await expect(crearTitularidad({ vehiculoId: vehiculo.id, desde: '2030-06-01' })).resolves.toBeDefined();
  });

  it('acepta el mismo período en otro vehículo', async () => {
    await crearTitularidad({ desde: '2030-01-01' });

    await expect(crearTitularidad({ desde: '2030-01-01' })).resolves.toBeDefined();
  });

  it.each([
    ['termina el mismo día que empieza', '2030-01-01'],
    ['termina antes de empezar', '2029-12-31'],
  ])('rechaza una titularidad que %s', async (_caso, hasta) => {
    await expect(errorSql(crearTitularidad({ desde: '2030-01-01', hasta }))).resolves.toEqual(
      check('ck_titularidad_rango'),
    );
  });
});

describe('I3: patente, VIN, email y documento son únicos', () => {
  it('rechaza una patente repetida', async () => {
    await crearVehiculo({ patente: 'AB123CD' });

    await expect(errorSql(crearVehiculo({ patente: 'AB123CD' }))).resolves.toEqual(
      unico('vehiculos_patente_key'),
    );
  });

  it('rechaza un VIN repetido pero acepta varios vehículos sin VIN', async () => {
    await crearVehiculo({ vin: 'ABCDEFGH12345678' });

    await expect(errorSql(crearVehiculo({ vin: 'ABCDEFGH12345678' }))).resolves.toEqual(
      unico('vehiculos_vin_key'),
    );
    await expect(crearVehiculo({ vin: null })).resolves.toBeDefined();
    await expect(crearVehiculo({ vin: null })).resolves.toBeDefined();
  });

  it('rechaza un email repetido sin distinguir mayúsculas', async () => {
    await crearUsuario({ email: 'Ana@Taller.test' });

    await expect(errorSql(crearUsuario({ email: 'ana@taller.test' }))).resolves.toEqual(
      unico('usuarios_email_key'),
    );
  });

  it('rechaza el mismo documento pero acepta el mismo número con otro tipo', async () => {
    await crearCliente({ tipoDocumento: 'DNI', nroDocumento: '30111222' });

    await expect(errorSql(crearCliente({ tipoDocumento: 'DNI', nroDocumento: '30111222' }))).resolves.toEqual(
      unico('uq_clientes_documento'),
    );
    await expect(
      crearCliente({ tipoDocumento: 'PASAPORTE', nroDocumento: '30111222' }),
    ).resolves.toBeDefined();
  });

  it('acepta varios clientes sin cuenta web pero no dos con la misma cuenta', async () => {
    await crearCliente({ usuarioId: null });
    await expect(crearCliente({ usuarioId: null })).resolves.toBeDefined();

    const usuario = await crearUsuario({ rol: 'CLIENTE' });
    await crearCliente({ usuarioId: usuario.id });
    await expect(errorSql(crearCliente({ usuarioId: usuario.id }))).resolves.toEqual(
      unico('clientes_usuario_id_key'),
    );
  });

  // La normalización (mayúsculas, sin espacios) es de la aplicación: la base rechaza lo no normalizado.
  it.each([
    ['en minúsculas', 'ab123cd'],
    ['con guiones', 'AB-123-CD'],
    ['demasiado corta', 'AB123'],
  ])('rechaza una patente %s', async (_caso, patente) => {
    await expect(errorSql(crearVehiculo({ patente }))).resolves.toEqual(check('vehiculos_patente_check'));
  });

  it.each([
    ['en minúsculas', 'abcdefgh12345678'],
    ['demasiado corto', 'ABC123'],
  ])('rechaza un VIN %s', async (_caso, vin) => {
    await expect(errorSql(crearVehiculo({ vin }))).resolves.toEqual(check('vehiculos_vin_check'));
  });

  it.each([
    ['demasiado corto', '12345'],
    ['con minúsculas', 'abc12345'],
    ['con puntos', '30.111.222'],
  ])('rechaza un documento %s', async (_caso, nroDocumento) => {
    await expect(errorSql(crearCliente({ nroDocumento }))).resolves.toEqual(
      check('clientes_nro_documento_check'),
    );
  });

  it('rechaza un año anterior a 1950', async () => {
    await expect(errorSql(crearVehiculo({ anio: 1949 }))).resolves.toEqual(check('vehiculos_anio_check'));
    await expect(crearVehiculo({ anio: 1950 })).resolves.toBeDefined();
  });
});
