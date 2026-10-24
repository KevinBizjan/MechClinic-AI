import {
  cancelarOtSchema,
  estadoMotorAltaSchema,
  idParamsSchema,
  listarOrdenesTrabajoQuerySchema,
  otAltaSchema,
  pausarEsperaRepuestosSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { OrdenesTrabajoController } from './ordenes-trabajo.controller';

/**
 * /api/v1/ordenes-trabajo (docs/requisitos/02 §3): el detalle por id lo puede pedir cualquier rol autenticado
 * (un CLIENTE sólo ve las suyas: lo decide el servicio); el tablero y el estado del motor son del taller
 * (ADMIN, MECANICO); pausar/reanudar/finalizar son de MECANICO; recepción, entregar y cancelar, de ADMIN.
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
  soloTaller.put(
    '/:id/estado-motor',
    validate({ params: idParamsSchema, body: estadoMotorAltaSchema }),
    controller.actualizarEstadoMotor,
  );
  router.use(soloTaller);

  const soloMecanico = Router();
  soloMecanico.use(requireRole('MECANICO'));
  soloMecanico.post(
    '/:id/pausar-espera-repuestos',
    validate({ params: idParamsSchema, body: pausarEsperaRepuestosSchema }),
    controller.pausar,
  );
  soloMecanico.post('/:id/reanudar', validate({ params: idParamsSchema }), controller.reanudar);
  soloMecanico.post('/:id/finalizar', validate({ params: idParamsSchema }), controller.finalizar);
  router.use(soloMecanico);

  const soloAdmin = Router();
  soloAdmin.use(requireRole('ADMIN'));
  soloAdmin.post('/', validate({ body: otAltaSchema }), controller.crear);
  soloAdmin.post('/:id/entregar', validate({ params: idParamsSchema }), controller.entregar);
  soloAdmin.post(
    '/:id/cancelar',
    validate({ params: idParamsSchema, body: cancelarOtSchema }),
    controller.cancelar,
  );
  router.use(soloAdmin);

  return router;
}
