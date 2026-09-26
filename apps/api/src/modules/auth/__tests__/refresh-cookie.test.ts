import { describe, expect, it } from 'vitest';
import { leerCookieRefresh, opcionesCookieRefresh } from '../refresh-cookie';

const conCookie = (cookie?: string) => ({ headers: { cookie } });

describe('leerCookieRefresh', () => {
  it.each([
    ['refresh_token=abc-123_XYZ', 'abc-123_XYZ'],
    ['otra=1; refresh_token=abc; tercera=3', 'abc'],
    [' refresh_token = abc ', 'abc'],
  ])('lee %j', (cookie, esperado) => {
    expect(leerCookieRefresh(conCookie(cookie))).toBe(esperado);
  });

  it.each([undefined, '', 'otra=1', 'refresh_token=', 'refresh_token_viejo=abc', 'refresh_token'])(
    'devuelve null con %j',
    (cookie) => {
      expect(leerCookieRefresh(conCookie(cookie))).toBeNull();
    },
  );

  it('no lanza con un valor mal codificado', () => {
    expect(leerCookieRefresh(conCookie('refresh_token=%E0%A4%A'))).toBe('%E0%A4%A');
  });
});

describe('opcionesCookieRefresh', () => {
  it('limita la cookie a las rutas de auth y la oculta de JavaScript', () => {
    expect(opcionesCookieRefresh(true, 7)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/api/v1/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  });
});
