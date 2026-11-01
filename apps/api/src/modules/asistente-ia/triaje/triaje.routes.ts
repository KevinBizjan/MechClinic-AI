import { idParamsSchema, mensajeTriajeSchema, reservaTriajeSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../../shared/http/autenticacion';
import { limiteMensajesTriaje } from '../../../shared/http/rate-limit';
import { validate } from '../../../shared/http/validate';
import type { TriajeController } from './triaje.controller';

/**
 * /api/v1/triaje/conversaciones (docs/02 §10.2, RF5): sólo clientes autenticados (docs/04 §8). El límite de
 * mensajes por hora va en el envío de mensajes, que es lo único que llama al LLM.
 */
export function crearRutasTriaje(controller: TriajeController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.post('/', controller.iniciar);
  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);
  router.use('/:id/mensajes', limiteMensajesTriaje());
  router.post(
    '/:id/mensajes',
    validate({ params: idParamsSchema, body: mensajeTriajeSchema }),
    controller.mandarMensaje,
  );
  router.post(
    '/:id/reserva',
    validate({ params: idParamsSchema, body: reservaTriajeSchema }),
    controller.reservar,
  );

  return router;
}
