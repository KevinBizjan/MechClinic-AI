import { eq } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { usuarios } from '../../src/db/schema';
import { appDeTest } from '../app';
import { CLAVE, cookieRefresh, crearCuentaCliente, crearCuentaEmpleado, login, refrescar } from './cuentas';

const CLAVE_NUEVA = 'otra-clave-segura';

async function sesionIniciada(tipo: 'empleado' | 'cliente' = 'empleado') {
  const app = appDeTest();
  const { usuario } =
    tipo === 'empleado' ? await crearCuentaEmpleado('MECANICO') : await crearCuentaCliente();
  const res = await login(app, usuario.email);
  return { app, usuario, accessToken: res.body.accessToken as string, cookie: cookieRefresh(res) };
}

const cambiarPassword = (
  app: ReturnType<typeof appDeTest>,
  accessToken: string,
  body: Record<string, string>,
  cookie?: string,
) => {
  const peticion = request(app)
    .post('/api/v1/auth/cambiar-password')
    .set('Authorization', `Bearer ${accessToken}`)
    .send(body);
  return cookie ? peticion.set('Cookie', cookie) : peticion;
};

describe('GET /api/v1/auth/me', () => {
  it('devuelve el usuario de la sesión', async () => {
    const { app, usuario, accessToken } = await sesionIniciada('cliente');
    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: usuario.id, rol: 'CLIENTE', nombre: 'Marcos', empleadoId: null });
    expect(res.body).not.toHaveProperty('passwordHash');
  });

  it('sin token responde 401', async () => {
    const res = await request(appDeTest()).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
  });

  it('si el usuario se desactivó, el token todavía vigente ya no sirve para /me', async () => {
    const { app, usuario, accessToken } = await sesionIniciada();
    await db.update(usuarios).set({ activo: false }).where(eq(usuarios.id, usuario.id));
    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(401);
  });
});

describe('POST /api/v1/auth/cambiar-password', () => {
  it('con la contraseña actual incorrecta responde 400 con el error en ese campo', async () => {
    const { app, accessToken } = await sesionIniciada();
    const res = await cambiarPassword(app, accessToken, {
      passwordActual: 'mal',
      passwordNueva: CLAVE_NUEVA,
    });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      code: 'PASSWORD_ACTUAL_INCORRECTA',
      details: [{ campo: 'body.passwordActual', mensaje: 'La contraseña actual no es correcta.' }],
    });
  });

  it('con la actual correcta la cambia: la nueva sirve para ingresar y la vieja no', async () => {
    const { app, usuario, accessToken } = await sesionIniciada();
    const res = await cambiarPassword(app, accessToken, {
      passwordActual: CLAVE,
      passwordNueva: CLAVE_NUEVA,
    });
    expect(res.status).toBe(204);

    expect((await login(app, usuario.email, CLAVE)).status).toBe(401);
    expect((await login(app, usuario.email, CLAVE_NUEVA)).status).toBe(200);
  });

  it('cierra las otras sesiones del usuario y mantiene la actual', async () => {
    const { app, usuario, accessToken, cookie } = await sesionIniciada();
    const otroDispositivo = cookieRefresh(await login(app, usuario.email));

    await cambiarPassword(app, accessToken, { passwordActual: CLAVE, passwordNueva: CLAVE_NUEVA }, cookie);

    expect((await refrescar(app, otroDispositivo)).status).toBe(401);
    expect((await refrescar(app, cookie)).status).toBe(200);
  });

  it('valida la política de la contraseña nueva', async () => {
    const { app, accessToken } = await sesionIniciada();
    const res = await cambiarPassword(app, accessToken, { passwordActual: CLAVE, passwordNueva: 'corta' });
    expect(res.status).toBe(400);
    expect(res.body.details[0].campo).toBe('body.passwordNueva');
  });

  it('rechaza una contraseña nueva igual a la actual', async () => {
    const { app, accessToken } = await sesionIniciada();
    const res = await cambiarPassword(app, accessToken, { passwordActual: CLAVE, passwordNueva: CLAVE });
    expect(res.status).toBe(400);
    expect(res.body.details).toEqual([
      { campo: 'body.passwordNueva', mensaje: 'Tiene que ser distinta de la actual.' },
    ]);
  });

  it('sin token responde 401', async () => {
    const res = await request(appDeTest())
      .post('/api/v1/auth/cambiar-password')
      .send({ passwordActual: CLAVE, passwordNueva: CLAVE_NUEVA });
    expect(res.status).toBe(401);
  });
});
