import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { usuarios } from '../../src/db/schema';
import { appDeTest } from '../app';
import { cookieRefresh, crearCuentaCliente, crearCuentaEmpleado, login, refrescar } from '../auth/cuentas';

const ALTA = { nombre: 'Diego', apellido: 'Paz', email: 'Diego.Paz@Taller.ar', rol: 'MECANICO' };

let app: Express;
let admin: { id: number; token: string };

async function tokenDe(email: string): Promise<string> {
  const res = await login(app, email);
  return res.body.accessToken;
}

const comoAdmin = () => ({
  get: (ruta: string) =>
    request(app).get(`/api/v1/usuarios${ruta}`).set('Authorization', `Bearer ${admin.token}`),
  post: (ruta: string, body?: object) =>
    request(app).post(`/api/v1/usuarios${ruta}`).set('Authorization', `Bearer ${admin.token}`).send(body),
  patch: (ruta: string, body: object) =>
    request(app).patch(`/api/v1/usuarios${ruta}`).set('Authorization', `Bearer ${admin.token}`).send(body),
});

async function darDeAlta(datos: object = ALTA) {
  const res = await comoAdmin().post('', datos);
  expect(res.status).toBe(201);
  return res.body as { empleado: { id: number; email: string }; passwordTemporal: string };
}

beforeEach(async () => {
  app = appDeTest();
  const { usuario } = await crearCuentaEmpleado('ADMIN');
  admin = { id: usuario.id, token: await tokenDe(usuario.email) };
});

describe('permisos de /api/v1/usuarios', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/usuarios')).status).toBe(401);
  });

  it('un MECANICO y un CLIENTE reciben 403', async () => {
    const { usuario: mecanico } = await crearCuentaEmpleado('MECANICO');
    const { usuario: cliente } = await crearCuentaCliente();
    for (const email of [mecanico.email, cliente.email]) {
      const res = await request(app)
        .get('/api/v1/usuarios')
        .set('Authorization', `Bearer ${await tokenDe(email)}`);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('PROHIBIDO');
    }
  });
});

describe('alta de empleado', () => {
  it('crea usuario y perfil, y devuelve la contraseña temporal una sola vez', async () => {
    const res = await comoAdmin().post('', ALTA);
    expect(res.status).toBe(201);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.passwordTemporal).toMatch(/^[A-Za-z2-9]{12}$/);
    expect(res.body.empleado).toMatchObject({
      email: 'diego.paz@taller.ar',
      rol: 'MECANICO',
      nombre: 'Diego',
      apellido: 'Paz',
      activo: true,
      ultimoLoginEn: null,
    });
    const [fila] = await db.select().from(usuarios).where(eq(usuarios.id, res.body.empleado.id));
    expect(fila?.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('con la contraseña temporal se puede ingresar, y el empleado entra como MECANICO', async () => {
    const { empleado, passwordTemporal } = await darDeAlta();
    const res = await login(app, empleado.email, passwordTemporal);
    expect(res.status).toBe(200);
    expect(res.body.usuario).toMatchObject({ rol: 'MECANICO', nombre: 'Diego' });
  });

  it('ningún GET devuelve la contraseña ni su hash', async () => {
    const { empleado, passwordTemporal } = await darDeAlta();
    for (const res of [await comoAdmin().get(''), await comoAdmin().get(`/${empleado.id}`)]) {
      const texto = JSON.stringify(res.body);
      expect(texto).not.toContain(passwordTemporal);
      expect(texto).not.toMatch(/passwordHash|password_hash|\$2[aby]\$/);
    }
  });

  it('rechaza un email que ya tiene usuario', async () => {
    await darDeAlta();
    const res = await comoAdmin().post('', { ...ALTA, nombre: 'Otro' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_EN_USO');
  });

  it('no permite dar de alta un CLIENTE por esta vía', async () => {
    const res = await comoAdmin().post('', { ...ALTA, rol: 'CLIENTE' });
    expect(res.status).toBe(400);
  });
});

describe('listado', () => {
  it('pagina, filtra por rol y busca por nombre o email, sin incluir clientes', async () => {
    await darDeAlta();
    await darDeAlta({ nombre: 'Carolina', apellido: 'Vega', email: 'carolina@taller.ar', rol: 'ADMIN' });
    await crearCuentaCliente();

    const todos = await comoAdmin().get('?pageSize=2');
    expect(todos.body.meta).toEqual({ page: 1, pageSize: 2, total: 3 });
    expect(todos.body.data).toHaveLength(2);

    const mecanicos = await comoAdmin().get('?rol=MECANICO');
    expect(mecanicos.body.data.map((e: { nombre: string }) => e.nombre)).toEqual(['Diego']);

    const porNombre = await comoAdmin().get(`?q=${encodeURIComponent('diego paz')}`);
    expect(porNombre.body.meta.total).toBe(1);
    const porEmail = await comoAdmin().get('?q=carolina@');
    expect(porEmail.body.data[0].nombre).toBe('Carolina');
  });

  it('un comodín en la búsqueda se toma literal', async () => {
    await darDeAlta();
    expect((await comoAdmin().get('?q=%25')).body.meta.total).toBe(0);
  });
});

describe('edición', () => {
  it('edita nombre, email y rol', async () => {
    const { empleado } = await darDeAlta();
    const res = await comoAdmin().patch(`/${empleado.id}`, {
      nombre: 'Diego Martín',
      email: 'dmpaz@taller.ar',
      rol: 'ADMIN',
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ nombre: 'Diego Martín', email: 'dmpaz@taller.ar', rol: 'ADMIN' });
  });

  it('un ADMIN no puede cambiar su propio rol', async () => {
    const res = await comoAdmin().patch(`/${admin.id}`, { rol: 'MECANICO' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PROPIA_CUENTA');
  });

  it('un id de cliente o inexistente es 404', async () => {
    const { usuario: cliente } = await crearCuentaCliente();
    expect((await comoAdmin().patch(`/${cliente.id}`, { nombre: 'X' })).status).toBe(404);
    expect((await comoAdmin().get('/999999')).status).toBe(404);
  });
});

describe('desactivar y reactivar', () => {
  it('un empleado desactivado no puede ingresar ni renovar su sesión', async () => {
    const { empleado, passwordTemporal } = await darDeAlta();
    const sesion = await login(app, empleado.email, passwordTemporal);

    const res = await comoAdmin().post(`/${empleado.id}/desactivar`);
    expect(res.status).toBe(200);
    expect(res.body.activo).toBe(false);
    expect((await login(app, empleado.email, passwordTemporal)).status).toBe(401);
    expect((await refrescar(app, cookieRefresh(sesion))).status).toBe(401);

    expect((await comoAdmin().post(`/${empleado.id}/reactivar`)).body.activo).toBe(true);
    expect((await login(app, empleado.email, passwordTemporal)).status).toBe(200);
  });

  it('un ADMIN no puede desactivarse a sí mismo', async () => {
    const res = await comoAdmin().post(`/${admin.id}/desactivar`);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PROPIA_CUENTA');
  });
});

describe('restablecer contraseña', () => {
  it('genera otra temporal: la anterior deja de servir y se cierran las sesiones abiertas', async () => {
    const { empleado, passwordTemporal } = await darDeAlta();
    const sesion = await login(app, empleado.email, passwordTemporal);

    const res = await comoAdmin().post(`/${empleado.id}/restablecer-password`);
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const nueva = res.body.passwordTemporal as string;
    expect(nueva).not.toBe(passwordTemporal);

    expect((await login(app, empleado.email, passwordTemporal)).status).toBe(401);
    expect((await refrescar(app, cookieRefresh(sesion))).status).toBe(401);
    expect((await login(app, empleado.email, nueva)).status).toBe(200);
  });

  it('no se puede sobre la propia cuenta', async () => {
    const res = await comoAdmin().post(`/${admin.id}/restablecer-password`);
    expect(res.status).toBe(422);
  });
});
