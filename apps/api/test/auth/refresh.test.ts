import { eq, sql } from 'drizzle-orm';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { refreshTokens, usuarios } from '../../src/db/schema';
import { hashRefreshToken } from '../../src/modules/auth/auth.service';
import { appDeTest } from '../app';
import { cookieRefresh, crearCuentaEmpleado, login, refrescar, valorCookie } from './cuentas';

const SESION_INVALIDA = { status: 401, code: 'SESION_INVALIDA' };

async function sesionIniciada() {
  const app = appDeTest();
  const { usuario } = await crearCuentaEmpleado();
  const res = await login(app, usuario.email);
  return { app, usuario, cookie: cookieRefresh(res) };
}

const tokensDe = (usuarioId: number) =>
  db.select().from(refreshTokens).where(eq(refreshTokens.usuarioId, usuarioId)).orderBy(refreshTokens.id);

describe('POST /api/v1/auth/refresh', () => {
  it('rota el token: emite otro access y otra cookie, y encadena el viejo con el nuevo', async () => {
    const { app, usuario, cookie } = await sesionIniciada();
    const res = await refrescar(app, cookie);

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.usuario.id).toBe(usuario.id);
    const nueva = cookieRefresh(res);
    expect(nueva).not.toBe(cookie);

    const [vieja, actual] = await tokensDe(usuario.id);
    expect(vieja?.tokenHash).toBe(hashRefreshToken(valorCookie(cookie)));
    expect(vieja?.revocadoEn).toBeInstanceOf(Date);
    expect(vieja?.reemplazadoPor).toBe(actual?.id);
    expect(actual?.tokenHash).toBe(hashRefreshToken(valorCookie(nueva)));
    expect(actual?.revocadoEn).toBeNull();
  });

  it('reusar un token ya rotado da 401 y revoca también la sesión nueva', async () => {
    const { app, usuario, cookie } = await sesionIniciada();
    const nueva = cookieRefresh(await refrescar(app, cookie));

    const reuso = await refrescar(app, cookie);
    expect(reuso.status).toBe(401);
    expect(reuso.body).toMatchObject(SESION_INVALIDA);

    expect((await refrescar(app, nueva)).status).toBe(401);
    for (const token of await tokensDe(usuario.id)) expect(token.revocadoEn).toBeInstanceOf(Date);
  });

  it('el reuso revoca todas las sesiones del usuario, también las de otros dispositivos', async () => {
    const { app, usuario, cookie } = await sesionIniciada();
    const otroDispositivo = cookieRefresh(await login(app, usuario.email));
    await refrescar(app, cookie);

    await refrescar(app, cookie);
    expect((await refrescar(app, otroDispositivo)).status).toBe(401);
  });

  it('sin cookie o con un token desconocido da 401', async () => {
    const app = appDeTest();
    expect((await refrescar(app)).body).toMatchObject(SESION_INVALIDA);
    expect((await refrescar(app, 'refresh_token=desconocido')).body).toMatchObject(SESION_INVALIDA);
  });

  it('un token vencido da 401', async () => {
    const { app, usuario, cookie } = await sesionIniciada();
    await db
      .update(refreshTokens)
      .set({ expiraEn: sql`now() - interval '1 second'` })
      .where(eq(refreshTokens.usuarioId, usuario.id));
    expect((await refrescar(app, cookie)).status).toBe(401);
  });

  it('un usuario desactivado ya no puede refrescar', async () => {
    const { app, usuario, cookie } = await sesionIniciada();
    await db.update(usuarios).set({ activo: false }).where(eq(usuarios.id, usuario.id));
    expect((await refrescar(app, cookie)).status).toBe(401);
    const [token] = await tokensDe(usuario.id);
    expect(token?.revocadoEn).toBeInstanceOf(Date);
  });
});

describe('POST /api/v1/auth/logout', () => {
  it('revoca la sesión y borra la cookie', async () => {
    const { app, usuario, cookie } = await sesionIniciada();
    const res = await request(app).post('/api/v1/auth/logout').set('Cookie', cookie);

    expect(res.status).toBe(204);
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/refresh_token=;/);
    expect(setCookie).toContain('Expires=Thu, 01 Jan 1970');
    expect(setCookie).toContain('Path=/api/v1/auth');

    const [token] = await tokensDe(usuario.id);
    expect(token?.revocadoEn).toBeInstanceOf(Date);
    expect((await refrescar(app, cookie)).status).toBe(401);
  });

  it('sin cookie también responde 204', async () => {
    expect((await request(appDeTest()).post('/api/v1/auth/logout')).status).toBe(204);
  });
});
