import { describe, expect, it, vi } from 'vitest';
import { simularApi } from '@/test/api-falsa';
import { sesionDe } from '@/test/renderizar';
import { ErrorApi, http, refrescarSesion } from '../http';
import { guardarSesion, leerSesion, obtenerAccessToken } from '../sesion';

const SESION_RENOVADA = { ...sesionDe('ADMIN'), accessToken: 'token-renovado' };

const autorizacion = (init: RequestInit) => new Headers(init.headers).get('Authorization');

describe('http', () => {
  it('adjunta el Bearer del token en memoria', async () => {
    guardarSesion(sesionDe('ADMIN'));
    const fetchFalso = simularApi({ 'GET /api/v1/auth/me': { status: 200, body: { ok: true } } });
    await http('/auth/me');
    expect(autorizacion(fetchFalso.mock.calls[0]?.[1] ?? {})).toBe('Bearer token-ADMIN');
  });

  it('ante un 401 renueva la sesión una vez y reintenta con el token nuevo', async () => {
    guardarSesion(sesionDe('ADMIN'));
    const fetchFalso = simularApi({
      'GET /api/v1/auth/me': (init) =>
        autorizacion(init) === 'Bearer token-renovado'
          ? { status: 200, body: { ok: true } }
          : { status: 401 },
      'POST /api/v1/auth/refresh': { status: 200, body: SESION_RENOVADA },
    });

    await expect(http('/auth/me')).resolves.toEqual({ ok: true });
    expect(obtenerAccessToken()).toBe('token-renovado');
    expect(fetchFalso.mock.calls.map(([url]) => url)).toEqual([
      '/api/v1/auth/me',
      '/api/v1/auth/refresh',
      '/api/v1/auth/me',
    ]);
  });

  it('varias requests con el token vencido comparten un único refresh', async () => {
    guardarSesion(sesionDe('ADMIN'));
    const fetchFalso = simularApi({
      'GET /api/v1/auth/me': (init) =>
        autorizacion(init) === 'Bearer token-renovado' ? { status: 200, body: {} } : { status: 401 },
      'POST /api/v1/auth/refresh': { status: 200, body: SESION_RENOVADA },
    });

    await Promise.all([http('/auth/me'), http('/auth/me'), http('/auth/me')]);
    const refrescos = fetchFalso.mock.calls.filter(([url]) => url === '/api/v1/auth/refresh');
    expect(refrescos).toHaveLength(1);
  });

  it('si el refresh falla, cierra la sesión y propaga el 401', async () => {
    guardarSesion(sesionDe('ADMIN'));
    simularApi({
      'GET /api/v1/auth/me': { status: 401, body: { status: 401, code: 'TOKEN_INVALIDO', message: 'x' } },
      'POST /api/v1/auth/refresh': {
        status: 401,
        body: { status: 401, code: 'SESION_INVALIDA', message: 'x' },
      },
    });

    await expect(http('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(leerSesion().estado).toBe('anonima');
    expect(obtenerAccessToken()).toBeNull();
  });

  it('las rutas públicas no llevan Bearer ni intentan renovar', async () => {
    guardarSesion(sesionDe('ADMIN'));
    const fetchFalso = simularApi({
      'POST /api/v1/auth/login': {
        status: 401,
        body: { status: 401, code: 'CREDENCIALES_INVALIDAS', message: 'x' },
      },
    });
    await expect(http('/auth/login', { method: 'POST', body: {}, publica: true })).rejects.toBeInstanceOf(
      ErrorApi,
    );
    expect(fetchFalso).toHaveBeenCalledOnce();
    expect(autorizacion(fetchFalso.mock.calls[0]?.[1] ?? {})).toBeNull();
  });

  it('el error lleva code, requestId, errores por campo y Retry-After', async () => {
    simularApi({
      'POST /api/v1/auth/login': {
        status: 429,
        headers: { 'X-Request-Id': '8f2c1a94', 'Retry-After': '42' },
        body: {
          status: 429,
          code: 'DEMASIADOS_INTENTOS',
          message: 'Demasiados intentos.',
          details: [{ campo: 'body.email', mensaje: 'm' }],
        },
      },
    });
    const error = await http('/auth/login', { method: 'POST', publica: true }).catch((e: unknown) => e);
    expect(error).toMatchObject({
      status: 429,
      code: 'DEMASIADOS_INTENTOS',
      requestId: '8f2c1a94',
      reintentarEn: 42,
    });
    expect((error as ErrorApi).erroresDeCampo).toEqual([{ campo: 'email', mensaje: 'm' }]);
  });

  it('sin conexión lanza SIN_CONEXION', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(http('/auth/me')).rejects.toMatchObject({ status: 0, code: 'SIN_CONEXION' });
  });
});

describe('http con DELETE', () => {
  it('manda el método y una respuesta 204 sin cuerpo se resuelve como null', async () => {
    guardarSesion(sesionDe('ADMIN'));
    const fetchFalso = simularApi({ 'DELETE /api/v1/bloqueos/4': { status: 204 } });

    await expect(http('/bloqueos/4', { method: 'DELETE' })).resolves.toBeNull();
    expect(fetchFalso.mock.calls[0]?.[1]?.method).toBe('DELETE');
  });

  it('un 404 propaga el error de la API', async () => {
    guardarSesion(sesionDe('ADMIN'));
    simularApi({
      'DELETE /api/v1/bloqueos/4': {
        status: 404,
        body: { status: 404, code: 'NO_ENCONTRADO', message: 'No existe ese bloqueo.', details: null },
      },
    });

    await expect(http('/bloqueos/4', { method: 'DELETE' })).rejects.toMatchObject({
      status: 404,
      code: 'NO_ENCONTRADO',
    });
  });
});

describe('refrescarSesion', () => {
  it('con cookie válida deja la sesión iniciada; sin cookie, anónima', async () => {
    simularApi({ 'POST /api/v1/auth/refresh': { status: 200, body: sesionDe('CLIENTE') } });
    expect(await refrescarSesion()).toBe(true);
    expect(leerSesion()).toMatchObject({ estado: 'autenticada', usuario: { rol: 'CLIENTE' } });

    simularApi({ 'POST /api/v1/auth/refresh': { status: 401, body: {} } });
    expect(await refrescarSesion()).toBe(false);
    expect(leerSesion().estado).toBe('anonima');
  });
});
