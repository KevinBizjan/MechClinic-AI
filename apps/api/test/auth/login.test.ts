import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { refreshTokens, usuarios } from '../../src/db/schema';
import { hashRefreshToken } from '../../src/modules/auth/auth.service';
import { appDeTest, contenedorDeTest } from '../app';
import { CLAVE, cookieRefresh, crearCuentaCliente, crearCuentaEmpleado, login, valorCookie } from './cuentas';

const CREDENCIALES_INVALIDAS = {
  status: 401,
  code: 'CREDENCIALES_INVALIDAS',
  message: 'Email o contraseña incorrectos.',
  details: null,
};

describe('POST /api/v1/auth/login', () => {
  it('con credenciales de un empleado devuelve el access token, el usuario y la cookie de refresh', async () => {
    const { usuario, empleado } = await crearCuentaEmpleado('ADMIN');
    const res = await login(appDeTest(), usuario.email);

    expect(res.status).toBe(200);
    expect(res.body.usuario).toEqual({
      id: usuario.id,
      email: usuario.email,
      rol: 'ADMIN',
      nombre: 'Ana',
      apellido: 'Gómez',
      clienteId: null,
      empleadoId: empleado.id,
    });
    expect(Object.keys(res.body)).toEqual(['accessToken', 'usuario']);
    expect(res.headers['cache-control']).toBe('no-store');

    const actor = await contenedorDeTest().accessTokens.verificar(res.body.accessToken);
    expect(actor).toEqual({ usuarioId: usuario.id, rol: 'ADMIN', empleadoId: empleado.id });
  });

  it('manda el refresh en una cookie httpOnly, SameSite=Strict y limitada a /api/v1/auth', async () => {
    const { usuario } = await crearCuentaEmpleado();
    const res = await login(appDeTest(), usuario.email);
    const setCookie = String(res.headers['set-cookie']);
    expect(setCookie).toMatch(/refresh_token=[A-Za-z0-9_-]{43};/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Path=/api/v1/auth');
    // Fuera de production no lleva Secure: la API corre en http://localhost.
    expect(setCookie).not.toContain('Secure');
  });

  it('guarda sólo el SHA-256 del refresh y registra el ingreso', async () => {
    const { usuario } = await crearCuentaEmpleado();
    const res = await login(appDeTest(), usuario.email);
    const token = valorCookie(cookieRefresh(res));

    const filas = await db.select().from(refreshTokens).where(eq(refreshTokens.usuarioId, usuario.id));
    expect(filas).toHaveLength(1);
    expect(filas[0]?.tokenHash).toBe(hashRefreshToken(token));
    expect(filas[0]?.tokenHash).not.toContain(token);

    const [actualizado] = await db.select().from(usuarios).where(eq(usuarios.id, usuario.id));
    expect(actualizado?.ultimoLoginEn).toBeInstanceOf(Date);
  });

  it('un cliente recibe su clienteId en el token', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const res = await login(appDeTest(), usuario.email);
    expect(res.body.usuario).toMatchObject({ rol: 'CLIENTE', clienteId: cliente.id, empleadoId: null });
    const actor = await contenedorDeTest().accessTokens.verificar(res.body.accessToken);
    expect(actor).toEqual({ usuarioId: usuario.id, rol: 'CLIENTE', clienteId: cliente.id });
  });

  it('normaliza el email antes de buscarlo', async () => {
    const { usuario } = await crearCuentaEmpleado();
    const res = await login(appDeTest(), `  ${usuario.email.toUpperCase()} `);
    expect(res.status).toBe(200);
  });

  it('contraseña incorrecta, email inexistente y usuario inactivo dan el mismo 401 genérico', async () => {
    const app = appDeTest();
    const { usuario } = await crearCuentaEmpleado();
    const { usuario: inactivo } = await crearCuentaEmpleado('MECANICO', { activo: false });

    for (const res of [
      await login(app, usuario.email, 'otra-clave'),
      await login(app, 'nadie@taller.test'),
      await login(app, inactivo.email, CLAVE),
    ]) {
      expect(res.status).toBe(401);
      expect(res.body).toEqual(CREDENCIALES_INVALIDAS);
      expect(res.headers['set-cookie']).toBeUndefined();
    }
  });

  it('valida el body', async () => {
    const res = await login(appDeTest(), 'no-es-un-email', '');
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { campo: string }) => d.campo)).toEqual(['body.email', 'body.password']);
  });

  it('al sexto intento fallido en un minuto responde 429, sólo para ese email', async () => {
    const app = appDeTest();
    const { usuario } = await crearCuentaEmpleado();
    for (let intento = 1; intento <= 5; intento++) {
      expect((await login(app, usuario.email, 'mal')).status).toBe(401);
    }

    const bloqueado = await login(app, usuario.email, CLAVE);
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.body).toEqual({
      status: 429,
      code: 'DEMASIADOS_INTENTOS',
      message: 'Demasiados intentos. Esperá 60 segundos y probá de nuevo.',
      details: null,
    });
    expect(Number(bloqueado.headers['retry-after'])).toBeGreaterThan(0);

    // Otro email desde la misma IP sigue pudiendo intentar.
    expect((await login(app, 'otro@taller.test', 'mal')).status).toBe(401);
  });

  it('los ingresos correctos no consumen intentos', async () => {
    const app = appDeTest();
    const { usuario } = await crearCuentaEmpleado();
    for (let intento = 1; intento <= 6; intento++) {
      expect((await login(app, usuario.email)).status).toBe(200);
    }
  });
});
