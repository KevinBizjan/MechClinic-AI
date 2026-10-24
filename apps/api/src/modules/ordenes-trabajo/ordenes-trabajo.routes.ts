import { idParamsSchema, listarOrdenesTrabajoQuerySchema, otAltaSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { OrdenesTrabajoController } from './ordenes-trabajo.controller';

/**
 * /api/v1/ordenes-trabajo (docs/requisitos/02 §3): el detalle por id lo puede pedir cualquier rol autenticado
 * (un CLIENTE sólo ve las suyas: lo decide el servicio); el tablero es sólo del taller (ADMIN, MECANICO) y la
 * recepción (alta) es sólo ADMIN.
 */
export function crearRutasOrdenesTrabajo(
  controller: OrdenesTrabajoController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);

  const soloTaller = Router();
  soloTaller.use(requireRole('ADMIN', 'MECANICO'));
  soloTaller.get('/', validate({ query: listarOrdenesTrabajoQuerySchema }), controller.listar);
  router.use(soloTaller);

  const soloAdmin = Router();
  soloAdmin.use(requireRole('ADMIN'));
  soloAdmin.post('/', validate({ body: otAltaSchema }), controller.crear);
  router.use(soloAdmin);

  return router;
}
