import type { CookieOptions, Request } from 'express';

export const COOKIE_REFRESH = 'refresh_token';

// ADR-005: sólo viaja a las rutas de auth, nunca la lee JavaScript y no sale del mismo sitio.
export function opcionesCookieRefresh(segura: boolean, dias: number): CookieOptions {
  return {
    httpOnly: true,
    secure: segura,
    sameSite: 'strict',
    path: '/api/v1/auth',
    maxAge: dias * 86_400_000,
  };
}

/** Valor de la cookie de refresh, o `null` si no vino. Express 5 no parsea cookies y es la única que se lee. */
export function leerCookieRefresh(req: Pick<Request, 'headers'>): string | null {
  for (const par of req.headers.cookie?.split(';') ?? []) {
    const separador = par.indexOf('=');
    if (separador === -1 || par.slice(0, separador).trim() !== COOKIE_REFRESH) continue;
    // Sin decodeURIComponent: el token es base64url (no se codifica) y un % suelto lanzaría URIError.
    const valor = par.slice(separador + 1).trim();
    return valor === '' ? null : valor;
  }
  return null;
}
