import {
  idSmallintParamsSchema,
  intervaloAltaSchema,
  intervaloEdicionSchema,
  listarIntervalosQuerySchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { IntervalosController } from './intervalos.controller';

/** /api/v1/intervalos-mantenimiento (docs/requisitos/03 H-5): el catálogo lo gestiona sólo el ADMIN. */
export function crearRutasIntervalos(controller: IntervalosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  router.use(requireRole('ADMIN'));

  router.get('/', validate({ query: listarIntervalosQuerySchema }), controller.listar);
  router.post('/', validate({ body: intervaloAltaSchema }), controller.crear);
  router.patch(
    '/:id',
    validate({ params: idSmallintParamsSchema, body: intervaloEdicionSchema }),
    controller.editar,
  );

  return router;
}
