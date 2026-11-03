import { idParamsSchema, iniciarConsultaSchema, mensajeConsultaSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../../shared/http/autenticacion';
import { limiteMensajesConsulta } from '../../../shared/http/rate-limit';
import { validate } from '../../../shared/http/validate';
import type { ConsultaController } from './consulta.controller';

/**
 * /api/v1/asistente/consultas (docs/requisitos/04 §5): sólo clientes autenticados, estrictamente de lectura
 * (IA-1). El límite de mensajes por hora va en el envío de mensajes, lo único que llama al LLM.
 */
export function crearRutasConsulta(controller: ConsultaController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireRole('CLIENTE'));

  router.post('/', validate({ body: iniciarConsultaSchema }), controller.iniciar);
  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);
  router.use('/:id/mensajes', limiteMensajesConsulta());
  router.post(
    '/:id/mensajes',
    validate({ params: idParamsSchema, body: mensajeConsultaSchema }),
    controller.mandarMensaje,
  );

  return router;
}
