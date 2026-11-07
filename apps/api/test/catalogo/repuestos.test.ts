import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { repuestos } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearRepuesto } from '../factories';

let app: Express;

const como = async (cuenta: Promise<{ usuario: { email: string } }>) =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), 'repuestos');

beforeEach(() => {
  app = appDeTest();
});

describe('GET /api/v1/repuestos', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/repuestos')).status).toBe(401);
  });

  it.each(['ADMIN', 'MECANICO'] as const)('un %s lista los repuestos', async (rol) => {
    await crearRepuesto({ codigo: 'REP-FRENOS-1', descripcion: 'Pastillas delanteras' });
    await crearRepuesto({ codigo: 'REP-FRENOS-2', descripcion: 'Discos traseros', activo: false });

    const res = await (await como(crearCuentaEmpleado(rol))).get();

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 2 });
  });

  it('filtra por activo y por texto', async () => {
    await crearRepuesto({ codigo: 'REP-A', descripcion: 'Pastillas delanteras' });
    const inactivo = await crearRepuesto({
      codigo: 'REP-B',
      descripcion: 'Correa de distribución',
      activo: false,
    });
    const sesion = await como(crearCuentaEmpleado('ADMIN'));

    expect((await sesion.get('?activo=true')).body.data).toHaveLength(1);
    expect((await sesion.get('?activo=false')).body.data.map((r: { id: number }) => r.id)).toEqual([
      inactivo.id,
    ]);
    expect((await sesion.get('?q=correa')).body.data.map((r: { id: number }) => r.id)).toEqual([inactivo.id]);
  });

  it('pagina el catálogo', async () => {
    for (let i = 0; i < 25; i++) await crearRepuesto({ codigo: `REP-PAG-${i}`, descripcion: `Pieza ${i}` });
    const sesion = await como(crearCuentaEmpleado('ADMIN'));

    const primera = await sesion.get('?page=1&pageSize=20');
    expect(primera.body.data).toHaveLength(20);
    expect(primera.body.meta).toMatchObject({ page: 1, pageSize: 20, total: 25 });

    const segunda = await sesion.get('?page=2&pageSize=20');
    expect(segunda.body.data).toHaveLength(5);
  });

  it('un CLIENTE también puede leer el catálogo', async () => {
    await crearRepuesto();

    expect((await (await como(crearCuentaCliente())).get()).status).toBe(200);
  });
});

describe('POST /api/v1/repuestos (ADMIN)', () => {
  it('crea un repuesto activo', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));

    const res = await admin.post('', {
      codigo: 'REP-100',
      descripcion: 'Filtro de aceite',
      marca: 'Bosch',
      precioReferencia: '4500.00',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      codigo: 'REP-100',
      descripcion: 'Filtro de aceite',
      marca: 'Bosch',
      precioReferencia: '4500.00',
      activo: true,
    });
  });

  it('un MECANICO no puede crear ni editar', async () => {
    const mecanico = await como(crearCuentaEmpleado('MECANICO'));
    const repuesto = await crearRepuesto();

    expect(
      (await mecanico.post('', { codigo: 'X', descripcion: 'x', precioReferencia: '1.00' })).status,
    ).toBe(403);
    expect((await mecanico.patch(`/${repuesto.id}`, { activo: false })).status).toBe(403);
  });

  it('un código repetido responde 409', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));
    await crearRepuesto({ codigo: 'REP-200' });

    const res = await admin.post('', { codigo: 'REP-200', descripcion: 'Otro', precioReferencia: '1.00' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CODIGO_EN_USO');
  });
});

describe('PATCH /api/v1/repuestos/:id (ADMIN)', () => {
  it('no se borra: se desactiva', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));
    const repuesto = await crearRepuesto();

    const res = await admin.patch(`/${repuesto.id}`, { activo: false });

    expect(res.status).toBe(200);
    expect(res.body.activo).toBe(false);
    expect(await db.select().from(repuestos).where(eq(repuestos.id, repuesto.id))).toHaveLength(1);
  });

  it('edita el precio de referencia', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));
    const repuesto = await crearRepuesto({ precioReferencia: '100.00' });

    const res = await admin.patch(`/${repuesto.id}`, { precioReferencia: '150.50' });

    expect(res.status).toBe(200);
    expect(res.body.precioReferencia).toBe('150.50');
  });

  it('un repuesto inexistente responde 404', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));

    expect((await admin.patch('/99999', { activo: false })).status).toBe(404);
  });

  it('sin cambios responde 400', async () => {
    const admin = await como(crearCuentaEmpleado('ADMIN'));
    const repuesto = await crearRepuesto();

    expect((await admin.patch(`/${repuesto.id}`, {})).status).toBe(400);
  });
});
