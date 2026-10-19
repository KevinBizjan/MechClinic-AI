import { disponibilidadQuerySchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { validate } from '../../shared/http/validate';
import type { DisponibilidadController } from './disponibilidad.controller';

/** /api/v1/disponibilidad (docs/02 §10.2, RF4): los horarios libres, para cualquier rol autenticado. */
export function crearRutasDisponibilidad(
  controller: DisponibilidadController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);
  router.get('/', validate({ query: disponibilidadQuerySchema }), controller.consultar);
  return router;
}
