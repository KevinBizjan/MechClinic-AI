import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { appDeTest } from '../app';
import { crearCuentaCliente, crearCuentaEmpleado, login } from '../auth/cuentas';
import { crearCliente } from '../factories';

const ALTA_DNI = {
  nombre: 'Julieta',
  apellido: 'Pérez',
  tipoDocumento: 'DNI' as const,
  nroDocumento: '30.123.456',
  telefono: '1155551234',
};

let app: Express;
let admin: { id: number; token: string };

async function tokenDe(email: string): Promise<string> {
  const res = await login(app, email);
  return res.body.accessToken;
}

const con = (token: string) => ({
  get: (ruta: string) => request(app).get(`/api/v1/clientes${ruta}`).set('Authorization', `Bearer ${token}`),
  post: (ruta: string, body?: object) =>
    request(app).post(`/api/v1/clientes${ruta}`).set('Authorization', `Bearer ${token}`).send(body),
  patch: (ruta: string, body: object) =>
    request(app).patch(`/api/v1/clientes${ruta}`).set('Authorization', `Bearer ${token}`).send(body),
});
const comoAdmin = () => con(admin.token);

async function darDeAlta(datos: object = ALTA_DNI) {
  const res = await comoAdmin().post('', datos);
  expect(res.status).toBe(201);
  return res.body as { id: number; nroDocumento: string };
}

beforeEach(async () => {
  app = appDeTest();
  const { usuario } = await crearCuentaEmpleado('ADMIN');
  admin = { id: usuario.id, token: await tokenDe(usuario.email) };
});

describe('permisos de /api/v1/clientes', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/clientes')).status).toBe(401);
  });

  it('un CLIENTE no puede listar ni dar de alta', async () => {
    const { usuario } = await crearCuentaCliente();
    const token = await tokenDe(usuario.email);
    expect((await con(token).get('')).status).toBe(403);
    expect((await con(token).post('', ALTA_DNI)).status).toBe(403);
  });

  it('un MECANICO lista pero no da de alta ni edita', async () => {
    const { usuario } = await crearCuentaEmpleado('MECANICO');
    const token = await tokenDe(usuario.email);
    expect((await con(token).get('')).status).toBe(200);
    expect((await con(token).post('', ALTA_DNI)).status).toBe(403);
    const { id } = await darDeAlta();
    expect((await con(token).patch(`/${id}`, { telefono: '1100000000' })).status).toBe(403);
  });
});

describe('alta en mostrador', () => {
  it('crea el cliente con DNI y con CUIT (persona jurídica, sin apellido)', async () => {
    const dni = await darDeAlta();
    expect(dni).toMatchObject({ nombre: 'Julieta', apellido: 'Pérez', nroDocumento: '30123456' });

    const cuit = await darDeAlta({
      nombre: 'Taller SRL',
      tipoDocumento: 'CUIT',
      nroDocumento: '20-12345678-6',
      telefono: '1155559999',
    });
    expect(cuit).toMatchObject({ apellido: null, nroDocumento: '20123456786', usuarioId: null });
  });

  it('rechaza un documento duplicado con 409', async () => {
    await darDeAlta();
    const res = await comoAdmin().post('', { ...ALTA_DNI, nombre: 'Otra Persona' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DOCUMENTO_EN_USO');
  });
});

describe('búsqueda y listado', () => {
  it('un solo buscador encuentra por documento (V-4) o por texto', async () => {
    await darDeAlta();
    await darDeAlta({ ...ALTA_DNI, nombre: 'Carolina', apellido: 'Vega', nroDocumento: '30999888' });

    const porDocumento = await comoAdmin().get('?q=30123456');
    expect(porDocumento.body.meta.total).toBe(1);
    expect(porDocumento.body.data[0].nombre).toBe('Julieta');

    const porTexto = await comoAdmin().get(`?q=${encodeURIComponent('carolina vega')}`);
    expect(porTexto.body.meta.total).toBe(1);

    const todos = await comoAdmin().get('?pageSize=1');
    expect(todos.body.meta).toEqual({ page: 1, pageSize: 1, total: 2 });
    expect(todos.body.data).toHaveLength(1);
  });
});

describe('obtener un cliente', () => {
  it('ADMIN y MECANICO ven cualquier cliente', async () => {
    const { id } = await darDeAlta();
    const { usuario: mecanico } = await crearCuentaEmpleado('MECANICO');
    expect((await comoAdmin().get(`/${id}`)).status).toBe(200);
    expect((await con(await tokenDe(mecanico.email)).get(`/${id}`)).status).toBe(200);
  });

  it('un CLIENTE ve el propio y un id ajeno le devuelve 404 (no 403)', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const ajeno = await crearCliente();
    const token = await tokenDe(usuario.email);

    expect((await con(token).get(`/${cliente.id}`)).status).toBe(200);
    expect((await con(token).get(`/${ajeno.id}`)).status).toBe(404);
  });

  it('un id inexistente es 404', async () => {
    expect((await comoAdmin().get('/999999')).status).toBe(404);
  });
});

describe('edición', () => {
  it('edita datos sueltos sin tocar el documento', async () => {
    const { id } = await darDeAlta();
    const res = await comoAdmin().patch(`/${id}`, { telefono: '1199998888' });
    expect(res.status).toBe(200);
    expect(res.body.telefono).toBe('1199998888');
  });

  it('cambia el documento si vienen tipo y número juntos, y lo rechaza si viene sólo uno', async () => {
    const { id } = await darDeAlta();
    const ok = await comoAdmin().patch(`/${id}`, { tipoDocumento: 'DNI', nroDocumento: '30999111' });
    expect(ok.status).toBe(200);
    expect(ok.body.nroDocumento).toBe('30999111');

    const incompleto = await comoAdmin().patch(`/${id}`, { tipoDocumento: 'CUIT' });
    expect(incompleto.status).toBe(400);
  });

  it('rechaza un documento que ya usa otro cliente, con 409', async () => {
    const { id } = await darDeAlta();
    await darDeAlta({ ...ALTA_DNI, nroDocumento: '30555444' });
    const res = await comoAdmin().patch(`/${id}`, { nroDocumento: '30555444', tipoDocumento: 'DNI' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('DOCUMENTO_EN_USO');
  });

  it('un id inexistente es 404', async () => {
    expect((await comoAdmin().patch('/999999', { telefono: '1100000000' })).status).toBe(404);
  });
});

describe('habilitar acceso web', () => {
  // El cambio de contraseña en sí (misma mecánica para cualquier rol) ya se prueba en
  // test/auth/sesion.test.ts "con la actual correcta la cambia"; acá sólo lo específico de M3: que la cuenta
  // recién habilitada sirva para ingresar con la temporal (checklist del hito M3, docs/plan).
  it('crea la cuenta, devuelve la temporal una sola vez y permite ingresar', async () => {
    const { id } = await darDeAlta();
    const res = await comoAdmin().post(`/${id}/acceso-web`, { email: 'julieta@taller.ar' });
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.cliente.usuarioId).not.toBeNull();
    const passwordTemporal = res.body.passwordTemporal as string;
    expect(passwordTemporal).toMatch(/^[A-Za-z2-9]{12}$/);

    const sesion = await login(app, 'julieta@taller.ar', passwordTemporal);
    expect(sesion.status).toBe(200);
    expect(sesion.body.usuario).toMatchObject({ rol: 'CLIENTE', nombre: 'Julieta' });

    const propio = await con(sesion.body.accessToken).get(`/${id}`);
    expect(propio.status).toBe(200);
  });

  it('rechaza un email que ya tiene usuario, con 409', async () => {
    const { usuario } = await crearCuentaEmpleado('MECANICO');
    const { id } = await darDeAlta();
    const res = await comoAdmin().post(`/${id}/acceso-web`, { email: usuario.email });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_EN_USO');
  });

  it('rechaza habilitar dos veces al mismo cliente, con 409', async () => {
    const { id } = await darDeAlta();
    await comoAdmin().post(`/${id}/acceso-web`, { email: 'julieta@taller.ar' });
    const res = await comoAdmin().post(`/${id}/acceso-web`, { email: 'otro-email@taller.ar' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ACCESO_YA_HABILITADO');
  });

  it('un id inexistente es 404', async () => {
    const res = await comoAdmin().post('/999999/acceso-web', { email: 'x@taller.ar' });
    expect(res.status).toBe(404);
  });
});
