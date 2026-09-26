import { loginSchema, registroSchema } from '@taller/shared';
import { Router } from 'express';
import { limiteLogin } from '../../shared/http/rate-limit';
import { validate } from '../../shared/http/validate';
import type { AuthController } from './auth.controller';

/** Rutas públicas de /api/v1/auth (docs/02 §10.2). El refresh y el logout se identifican por la cookie. */
export function crearRutasAuth(controller: AuthController): Router {
  const router = Router();
  router.post('/login', limiteLogin(), validate({ body: loginSchema }), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.post('/registro', validate({ body: registroSchema }), controller.registro);
  return router;
}
