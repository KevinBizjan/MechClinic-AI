import { configuracionEdicionSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { ConfiguracionController } from './configuracion.controller';

/** /api/v1/configuracion (docs/02 §10.2, RF4): lectura para cualquier rol autenticado; edición sólo ADMIN. */
export function crearRutasConfiguracion(
  controller: ConfiguracionController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', controller.obtener);

  // El rol va en un sub-router: ver la nota de clientes.routes.ts sobre la inferencia de tipos de Express.
  const escritura = Router();
  escritura.use(requireRole('ADMIN'));
  escritura.patch('/', validate({ body: configuracionEdicionSchema }), controller.editar);
  router.use(escritura);

  return router;
}
