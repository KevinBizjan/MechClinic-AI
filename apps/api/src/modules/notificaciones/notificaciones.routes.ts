import { idParamsSchema, listarNotificacionesQuerySchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { validate } from '../../shared/http/validate';
import type { NotificacionesController } from './notificaciones.controller';

/**
 * /api/v1/notificaciones (docs/02 §10.2): cualquier rol autenticado, siempre sobre las suyas (lo garantiza el
 * servicio con el `usuarioId` del actor).
 */
export function crearRutasNotificaciones(
  controller: NotificacionesController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listarNotificacionesQuerySchema }), controller.listar);
  router.post('/leer-todas', controller.leerTodas);
  router.post('/:id/leer', validate({ params: idParamsSchema }), controller.leer);

  return router;
}
