import {
  idParamsSchema,
  listarRepuestosQuerySchema,
  repuestoAltaSchema,
  repuestoEdicionSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { RepuestosController } from './repuestos.controller';

/** /api/v1/repuestos (docs/02 §10.2): lectura para cualquier rol autenticado; alta y edición, sólo ADMIN. */
export function crearRutasRepuestos(controller: RepuestosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listarRepuestosQuerySchema }), controller.listar);

  const soloAdmin = Router();
  soloAdmin.use(requireRole('ADMIN'));
  soloAdmin.post('/', validate({ body: repuestoAltaSchema }), controller.crear);
  soloAdmin.patch(
    '/:id',
    validate({ params: idParamsSchema, body: repuestoEdicionSchema }),
    controller.editar,
  );
  router.use(soloAdmin);

  return router;
}
