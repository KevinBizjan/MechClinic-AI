import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { titularidades } from '../../src/db/schema';
import { appDeTest } from '../app';
import { crearCuentaCliente, crearCuentaEmpleado, login } from '../auth/cuentas';
import { crearCliente } from '../factories';

const ALTA = { patente: 'abc 123', marca: 'Ford', modelo: 'Fiesta', anio: 2020 };

let app: Express;
let admin: { id: number; token: string };

async function tokenDe(email: string): Promise<string> {
  const res = await login(app, email);
  return res.body.accessToken;
}

const con = (token: string, base: string) => ({
  get: (ruta: string) => request(app).get(`${base}${ruta}`).set('Authorization', `Bearer ${token}`),
  post: (ruta: string, body?: object) =>
    request(app).post(`${base}${ruta}`).set('Authorization', `Bearer ${token}`).send(body),
  patch: (ruta: string, body: object) =>
    request(app).patch(`${base}${ruta}`).set('Authorization', `Bearer ${token}`).send(body),
});
const vehiculosCon = (token: string) => con(token, '/api/v1/vehiculos');
const clientesCon = (token: string) => con(token, '/api/v1/clientes');
const comoAdmin = () => vehiculosCon(admin.token);

async function darDeAlta(clienteId: number, datos: object = ALTA) {
  const res = await comoAdmin().post('', { ...datos, clienteId });
  expect(res.status).toBe(201);
  return res.body as { id: number; patente: string; titular: { clienteId: number } };
}

beforeEach(async () => {
  app = appDeTest();
  const { usuario } = await crearCuentaEmpleado('ADMIN');
  admin = { id: usuario.id, token: await tokenDe(usuario.email) };
});

describe('permisos de /api/v1/vehiculos', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/vehiculos/1')).status).toBe(401);
  });

  it('un MECANICO lee pero no da de alta, edita ni transfiere', async () => {
    const { usuario } = await crearCuentaEmpleado('MECANICO');
    const token = await tokenDe(usuario.email);
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);

    expect((await vehiculosCon(token).get(`/${id}`)).status).toBe(200);
    expect((await vehiculosCon(token).post('', { ...ALTA, clienteId: cliente.id })).status).toBe(403);
    expect((await vehiculosCon(token).patch(`/${id}`, { marca: 'Chevrolet' })).status).toBe(403);
    expect(
      (await vehiculosCon(token).post(`/${id}/transferir`, { clienteId: cliente.id, desde: '2030-02-01' }))
        .status,
    ).toBe(403);
  });
});

describe('alta de vehículo', () => {
  it('ADMIN da de alta con el titular que elige, y normaliza la patente', async () => {
    const cliente = await crearCliente();
    const vehiculo = await darDeAlta(cliente.id);
    expect(vehiculo).toMatchObject({ patente: 'ABC123', titular: { clienteId: cliente.id } });
  });

  it('ADMIN sin clienteId recibe 400', async () => {
    const res = await comoAdmin().post('', ALTA);
    expect(res.status).toBe(400);
  });

  it('CLIENTE da de alta su propio vehículo e ignora cualquier clienteId del body (V-6)', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const otro = await crearCliente();
    const token = await tokenDe(usuario.email);

    const res = await vehiculosCon(token).post('', { ...ALTA, patente: 'DEF456', clienteId: otro.id });
    expect(res.status).toBe(201);
    expect(res.body.titular.clienteId).toBe(cliente.id);
  });

  it('ADMIN: patente existente responde 409 PATENTE_EN_USO', async () => {
    const cliente = await crearCliente();
    await darDeAlta(cliente.id);
    const res = await comoAdmin().post('', { ...ALTA, clienteId: cliente.id });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PATENTE_EN_USO');
  });

  it('CLIENTE: patente de otro titular responde 409 genérico sin revelar el dueño (V-6)', async () => {
    const dueño = await crearCliente();
    await darDeAlta(dueño.id);
    const { usuario } = await crearCuentaCliente();
    const token = await tokenDe(usuario.email);

    const res = await vehiculosCon(token).post('', ALTA);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PATENTE_RECHAZADA');
    expect(JSON.stringify(res.body)).not.toContain(String(dueño.id));
  });
});

describe('ficha técnica', () => {
  it('ADMIN y MECANICO ven cualquier vehículo, por id y por patente', async () => {
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);
    const { usuario: mecanico } = await crearCuentaEmpleado('MECANICO');

    expect((await comoAdmin().get(`/${id}`)).status).toBe(200);
    const porPatente = await comoAdmin().get('?patente=abc123');
    expect(porPatente.status).toBe(200);
    expect(porPatente.body.id).toBe(id);
    expect((await vehiculosCon(await tokenDe(mecanico.email)).get(`/${id}`)).status).toBe(200);
  });

  it('un CLIENTE ve el propio y un vehículo ajeno le devuelve 404', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const { id: propio } = await darDeAlta(cliente.id);
    const ajeno = await crearCliente();
    const { id: idAjeno } = await darDeAlta(ajeno.id, { ...ALTA, patente: 'XYZ789' });
    const token = await tokenDe(usuario.email);

    expect((await vehiculosCon(token).get(`/${propio}`)).status).toBe(200);
    expect((await vehiculosCon(token).get(`/${idAjeno}`)).status).toBe(404);
  });

  it('un id o una patente inexistente son 404', async () => {
    expect((await comoAdmin().get('/999999')).status).toBe(404);
    expect((await comoAdmin().get('?patente=ZZZ999')).status).toBe(404);
  });

  it('la trazabilidad de titularidad va completa para ADMIN/MECANICO y sólo la propia para un CLIENTE', async () => {
    const original = await crearCliente({ nombre: 'Roberto', apellido: 'Sáenz' });
    const { id } = await darDeAlta(original.id);
    const { usuario, cliente: nuevo } = await crearCuentaCliente();
    await comoAdmin().post(`/${id}/transferir`, { clienteId: nuevo.id, desde: '2030-02-01' });

    const admin = await comoAdmin().get(`/${id}`);
    expect(admin.body.historialTitularidad).toHaveLength(2);
    expect(admin.body.historialTitularidad[0]).toMatchObject({
      clienteId: nuevo.id,
      desde: '2030-02-01',
      hasta: null,
    });
    expect(admin.body.historialTitularidad[1]).toMatchObject({ clienteId: original.id, nombre: 'Roberto' });

    const propio = await vehiculosCon(await tokenDe(usuario.email)).get(`/${id}`);
    expect(propio.body.historialTitularidad).toHaveLength(1);
    expect(propio.body.historialTitularidad[0].clienteId).toBe(nuevo.id);
    expect(JSON.stringify(propio.body)).not.toContain('Roberto');
  });
});

describe('GET /clientes/:id/vehiculos', () => {
  it('lista sólo los vehículos vigentes del cliente', async () => {
    const cliente = await crearCliente();
    await darDeAlta(cliente.id, { ...ALTA, patente: 'AAA111' });
    await darDeAlta(cliente.id, { ...ALTA, patente: 'BBB222' });
    const otro = await crearCliente();
    await darDeAlta(otro.id, { ...ALTA, patente: 'CCC333' });

    const res = await clientesCon(admin.token).get(`/${cliente.id}/vehiculos`);
    expect(res.status).toBe(200);
    expect(res.body.map((v: { patente: string }) => v.patente).sort()).toEqual(['AAA111', 'BBB222']);
  });

  it('un CLIENTE pidiendo los vehículos de otro cliente recibe 404', async () => {
    const { usuario } = await crearCuentaCliente();
    const otro = await crearCliente();
    const res = await clientesCon(await tokenDe(usuario.email)).get(`/${otro.id}/vehiculos`);
    expect(res.status).toBe(404);
  });
});

describe('edición', () => {
  it('ADMIN edita marca y modelo', async () => {
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);
    const res = await comoAdmin().patch(`/${id}`, { marca: 'Chevrolet', modelo: 'Onix' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ marca: 'Chevrolet', modelo: 'Onix' });
  });

  it('una patente que ya usa otro vehículo responde 409 PATENTE_EN_USO', async () => {
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);
    await darDeAlta(cliente.id, { ...ALTA, patente: 'ZZZ999' });
    const res = await comoAdmin().patch(`/${id}`, { patente: 'ZZZ999' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('PATENTE_EN_USO');
  });

  it('un VIN que ya usa otro vehículo responde 409 VIN_EN_USO', async () => {
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);
    await darDeAlta(cliente.id, { ...ALTA, patente: 'YYY888', vin: '1HGCM82633A123456' });
    const res = await comoAdmin().patch(`/${id}`, { vin: '1HGCM82633A123456' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('VIN_EN_USO');
  });

  it('un id inexistente es 404', async () => {
    expect((await comoAdmin().patch('/999999', { marca: 'X' })).status).toBe(404);
  });
});

describe('transferencia de titularidad', () => {
  it('es atómica: el nuevo titular lo ve, el anterior ya no, y queda el historial contiguo', async () => {
    const original = await crearCliente();
    const { id } = await darDeAlta(original.id);
    const nuevo = await crearCliente();

    const res = await comoAdmin().post(`/${id}/transferir`, { clienteId: nuevo.id, desde: '2030-02-01' });
    expect(res.status).toBe(200);
    expect(res.body.titular.clienteId).toBe(nuevo.id);

    const filas = await db
      .select()
      .from(titularidades)
      .where(eq(titularidades.vehiculoId, id))
      .orderBy(titularidades.desde);
    expect(filas).toHaveLength(2);
    // El alta real usa el default de la BD (`current_date`), no la fecha fija de las factories de test.
    expect(filas[0]).toMatchObject({ clienteId: original.id, hasta: '2030-02-01' });
    expect(filas[1]).toMatchObject({ clienteId: nuevo.id, desde: '2030-02-01', hasta: null });

    const vehiculosOriginal = await clientesCon(admin.token).get(`/${original.id}/vehiculos`);
    expect(vehiculosOriginal.body).toHaveLength(0);
    const vehiculosNuevo = await clientesCon(admin.token).get(`/${nuevo.id}/vehiculos`);
    expect(vehiculosNuevo.body).toHaveLength(1);
  });

  it('rechaza transferir al mismo titular actual', async () => {
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);
    const res = await comoAdmin().post(`/${id}/transferir`, { clienteId: cliente.id, desde: '2030-02-01' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('MISMO_TITULAR');
  });

  it('rechaza una fecha anterior o igual al inicio de la titularidad vigente', async () => {
    const cliente = await crearCliente();
    const { id } = await darDeAlta(cliente.id);
    const nuevo = await crearCliente();
    // El alta real deja `desde` en la fecha de hoy (default de la BD): cualquier fecha del pasado la precede.
    const res = await comoAdmin().post(`/${id}/transferir`, { clienteId: nuevo.id, desde: '2000-01-01' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('FECHA_INVALIDA');
  });

  it('un vehículo inexistente es 404', async () => {
    const nuevo = await crearCliente();
    const res = await comoAdmin().post('/999999/transferir', { clienteId: nuevo.id, desde: '2030-02-01' });
    expect(res.status).toBe(404);
  });
});
