import type { cambiarPasswordSchema, loginSchema, registroSchema } from '@taller/shared';
import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aSesionDTO, aUsuarioSesionDTO } from './auth.mapper';
import type { AuthService, SesionEmitida } from './auth.service';
import { COOKIE_REFRESH, leerCookieRefresh, opcionesCookieRefresh } from './refresh-cookie';

export interface ConfigCookieRefresh {
  /** `Secure` sólo en production: en desarrollo la API corre en http://localhost. */
  segura: boolean;
  dias: number;
}

export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookie: ConfigCookieRefresh,
  ) {}

  login = async (req: RequestValidado<{ body: typeof loginSchema }>, res: Response) => {
    const sesion = await this.auth.login(req.body.email, req.body.password);
    this.enviarSesion(res, 200, sesion);
  };

  refresh = async (req: Request, res: Response) => {
    const sesion = await this.auth.refresh(leerCookieRefresh(req));
    this.enviarSesion(res, 200, sesion);
  };

  logout = async (req: Request, res: Response) => {
    await this.auth.logout(leerCookieRefresh(req));
    res.clearCookie(COOKIE_REFRESH, this.opcionesCookie());
    res.status(204).end();
  };

  registro = async (req: RequestValidado<{ body: typeof registroSchema }>, res: Response) => {
    const sesion = await this.auth.registro(req.body);
    this.enviarSesion(res, 201, sesion);
  };

  me = async (req: Request, res: Response) => {
    res.json(aUsuarioSesionDTO(await this.auth.me(actorDe(req))));
  };

  cambiarPassword = async (req: RequestValidado<{ body: typeof cambiarPasswordSchema }>, res: Response) => {
    const { passwordActual, passwordNueva } = req.body;
    // La cookie llega porque la ruta está bajo /api/v1/auth: identifica la sesión que no se cierra.
    await this.auth.cambiarPassword(actorDe(req), passwordActual, passwordNueva, leerCookieRefresh(req));
    res.status(204).end();
  };

  private opcionesCookie() {
    return opcionesCookieRefresh(this.cookie.segura, this.cookie.dias);
  }

  private enviarSesion(res: Response, status: number, sesion: SesionEmitida): void {
    res.cookie(COOKIE_REFRESH, sesion.refreshToken, this.opcionesCookie());
    // Una respuesta con tokens no se guarda en ningún cache.
    res.set('Cache-Control', 'no-store');
    res.status(status).json(aSesionDTO(sesion));
  }
}
