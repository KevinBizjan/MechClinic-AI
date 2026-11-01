import type { RolUsuario } from '@taller/shared';
import type { RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../errors/app-error';
import type { Actor, ActorCliente } from '../types';

declare global {
  namespace Express {
    interface Request {
      /** Lo completa `authenticate`; los controladores lo leen con `actorDe(req)`. */
      actor?: Actor;
    }
  }
}

/** Lo único que `authenticate` necesita del módulo auth: así shared no depende de un módulo. */
export interface VerificadorAccessToken {
  verificar(token: string): Promise<Actor>;
}

/** Valida el `Authorization: Bearer <jwt>` y deja el actor en `req.actor` (docs/02 §7.1). */
export function crearAuthenticate(tokens: VerificadorAccessToken): RequestHandler {
  return async (req, _res, next) => {
    const [esquema, token, ...resto] = (req.headers.authorization ?? '').trim().split(/\s+/);
    if (esquema?.toLowerCase() !== 'bearer' || !token || resto.length > 0) throw new UnauthorizedError();
    req.actor = await tokens.verificar(token);
    next();
  };
}

/** RBAC por ruta (CLAUDE.md §6). Va siempre después de `authenticate`. */
export function requireRole(...roles: RolUsuario[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.actor) throw new UnauthorizedError();
    if (!roles.includes(req.actor.rol)) throw new ForbiddenError();
    next();
  };
}

/** Actor de una ruta protegida. Si falta, a la ruta le falta `authenticate`: es un error de programación. */
export function actorDe(req: { actor?: Actor }): Actor {
  if (!req.actor) throw new Error('La ruta usa actorDe(req) sin el middleware authenticate.');
  return req.actor;
}

/** Igual que `actorDe`, para una ruta que ya exige `requireRole('CLIENTE')` (p. ej. el asistente de triaje). */
export function actorClienteDe(req: { actor?: Actor }): ActorCliente {
  const actor = actorDe(req);
  if (actor.rol !== 'CLIENTE') throw new ForbiddenError();
  return actor;
}
