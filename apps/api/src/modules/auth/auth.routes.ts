import { cambiarPasswordSchema, loginSchema, ROLES_USUARIO, registroSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { limiteLogin } from '../../shared/http/rate-limit';
import { validate } from '../../shared/http/validate';
import type { AuthController } from './auth.controller';

/** /api/v1/auth (docs/02 §10.2). El refresh y el logout se identifican por la cookie, no por el Bearer. */
export function crearRutasAuth(controller: AuthController, authenticate: RequestHandler): Router {
  const router = Router();
  router.post('/login', limiteLogin(), validate({ body: loginSchema }), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.post('/registro', validate({ body: registroSchema }), controller.registro);

  // Cualquier rol, pero declarado explícitamente (CLAUDE.md §6).
  const autenticado = [authenticate, requireRole(...ROLES_USUARIO)];
  router.get('/me', ...autenticado, controller.me);
  router.post(
    '/cambiar-password',
    ...autenticado,
    validate({ body: cambiarPasswordSchema }),
    controller.cambiarPassword,
  );
  return router;
}
