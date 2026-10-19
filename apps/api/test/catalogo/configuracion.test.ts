import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearConfiguracion } from '../factories';

let app: Express;

const como = async (cuenta: Promise<{ usuario: { email: string } }>) =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), 'configuracion');

beforeEach(async () => {
  app = appDeTest();
  await crearConfiguracion({ nombreTaller: 'Taller Sur', telefonoContacto: '+54 11 5555-0100' });
});

describe('GET /api/v1/configuracion', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/configuracion')).status).toBe(401);
  });

  it.each(['ADMIN', 'MECANICO'] as const)('un %s ve toda la configuración', async (rol) => {
    const res = await (await como(crearCuentaEmpleado(rol))).get();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      nombreTaller: 'Taller Sur',
      telefonoContacto: '+54 11 5555-0100',
      zonaHoraria: 'America/Argentina/Buenos_Aires',
      granularidadTurnoMin: 30,
      anticipacionMinimaMin: 120,
      horizonteAgendaDias: 30,
      horasExpiracionPrereserva: 24,
      diasValidezPresupuesto: 7,
      tarifaHoraManoObra: '25000.00',
    });
    expect(typeof res.body.actualizadoEn).toBe('string');
  });

  it('un CLIENTE sólo ve contacto y reglas de la agenda, sin tarifa ni validez de presupuestos', async () => {
    const res = await (await como(crearCuentaCliente())).get();

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      nombreTaller: 'Taller Sur',
      telefonoContacto: '+54 11 5555-0100',
      zonaHoraria: 'America/Argentina/Buenos_Aires',
      granularidadTurnoMin: 30,
      anticipacionMinimaMin: 120,
      horizonteAgendaDias: 30,
      horasExpiracionPrereserva: 24,
    });
  });

  it('sin la fila de configuración responde 500 con el código de la request', async () => {
    const { db } = await import('../../src/db/client');
    const { configuracionTaller } = await import('../../src/db/schema');
    await db.delete(configuracionTaller);

    const res = await (await como(crearCuentaEmpleado('ADMIN'))).get();

    expect(res.status).toBe(500);
    expect(res.body.code).toBe('ERROR_INTERNO');
  });
});

describe('PATCH /api/v1/configuracion', () => {
  it('cambia sólo los campos enviados y devuelve la configuración completa', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));

    const res = await admin.patch('', { granularidadTurnoMin: 15, horizonteAgendaDias: 60 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      granularidadTurnoMin: 15,
      horizonteAgendaDias: 60,
      anticipacionMinimaMin: 120,
      nombreTaller: 'Taller Sur',
    });
    expect((await admin.get()).body).toMatchObject({ granularidadTurnoMin: 15, horizonteAgendaDias: 60 });
  });

  it('la tarifa viaja como string decimal y vuelve con dos decimales', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));

    const res = await admin.patch('', { tarifaHoraManoObra: '26500.5' });

    expect(res.body.tarifaHoraManoObra).toBe('26500.50');
  });

  it('actualiza la fecha de modificación', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));
    const antes = (await admin.get()).body.actualizadoEn;
    await new Promise((resolver) => setTimeout(resolver, 20));

    const despues = (await admin.patch('', { nombreTaller: 'Taller Norte' })).body.actualizadoEn;

    expect(Date.parse(despues)).toBeGreaterThan(Date.parse(antes));
  });

  it('cambia la zona horaria a otra válida', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));

    expect((await admin.patch('', { zonaHoraria: 'America/Montevideo' })).body.zonaHoraria).toBe(
      'America/Montevideo',
    );
  });

  it.each([
    ['un cuerpo vacío', {}],
    ['una granularidad que no es 15, 30 ni 60', { granularidadTurnoMin: 20 }],
    ['una tarifa como número', { tarifaHoraManoObra: 24000 }],
    ['una tarifa negativa', { tarifaHoraManoObra: '-1' }],
    ['una zona horaria inexistente', { zonaHoraria: 'Mars/Olympus' }],
    ['un horizonte de cero días', { horizonteAgendaDias: 0 }],
  ])('rechaza %s con 400', async (_caso, cuerpo) => {
    const res = await (await como(crearCuentaEmpleado('ADMIN'))).patch('', cuerpo);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDACION');
  });

  it('un MECANICO o un CLIENTE no pueden editarla', async () => {
    expect(
      (await (await como(crearCuentaEmpleado('MECANICO'))).patch('', { nombreTaller: 'X' })).status,
    ).toBe(403);
    expect((await (await como(crearCuentaCliente())).patch('', { nombreTaller: 'X' })).status).toBe(403);
  });

  it('sin token responde 401', async () => {
    expect((await request(app).patch('/api/v1/configuracion').send({ nombreTaller: 'X' })).status).toBe(401);
  });
});
