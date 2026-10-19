import { type RequestHandler, Router } from 'express';
import type { SubsistemasController } from './subsistemas.controller';

/** /api/v1/subsistemas (docs/02 §10.2): la taxonomía activa, para cualquier rol autenticado (el cliente elige uno al pedir turno). */
export function crearRutasSubsistemas(
  controller: SubsistemasController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);
  router.get('/', controller.listar);
  return router;
}
