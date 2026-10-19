import { bloqueoAltaSchema, idParamsSchema, listarBloqueosQuerySchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { BloqueosController } from './bloqueos.controller';

/** /api/v1/bloqueos (docs/02 §10.2, RF4): lectura ADMIN y MECANICO; alta, vista previa y baja sólo ADMIN. */
export function crearRutasBloqueos(controller: BloqueosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  const lectura = Router();
  lectura.use(requireRole('ADMIN', 'MECANICO'));
  lectura.get('/', validate({ query: listarBloqueosQuerySchema }), controller.listar);
  router.use(lectura);

  const escritura = Router();
  escritura.use(requireRole('ADMIN'));
  escritura.post('/vista-previa', validate({ body: bloqueoAltaSchema }), controller.vistaPrevia);
  escritura.post('/', validate({ body: bloqueoAltaSchema }), controller.crear);
  escritura.delete('/:id', validate({ params: idParamsSchema }), controller.quitar);
  router.use(escritura);

  return router;
}
