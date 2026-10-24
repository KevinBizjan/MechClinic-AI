import {
  idParamsSchema,
  itemAltaSchema,
  itemEdicionSchema,
  itemParamsSchema,
  renglonAltaSchema,
  renglonEdicionSchema,
  renglonParamsSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { PresupuestosController } from './presupuestos.controller';

/**
 * /api/v1/presupuestos (docs/requisitos/02 §3): la lectura es del taller (ADMIN, MECANICO); el editor de
 * renglones e ítems, sólo mientras el presupuesto esté BORRADOR (PR-1), es de MECANICO.
 */
export function crearRutasPresupuestos(
  controller: PresupuestosController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  const soloTaller = Router();
  soloTaller.use(requireRole('ADMIN', 'MECANICO'));
  soloTaller.get('/:id', validate({ params: idParamsSchema }), controller.obtener);
  router.use(soloTaller);

  const soloMecanico = Router();
  soloMecanico.use(requireRole('MECANICO'));
  soloMecanico.post(
    '/:id/renglones',
    validate({ params: idParamsSchema, body: renglonAltaSchema }),
    controller.crearRenglon,
  );
  soloMecanico.patch(
    '/:id/renglones/:renglonId',
    validate({ params: renglonParamsSchema, body: renglonEdicionSchema }),
    controller.editarRenglon,
  );
  soloMecanico.delete(
    '/:id/renglones/:renglonId',
    validate({ params: renglonParamsSchema }),
    controller.eliminarRenglon,
  );
  soloMecanico.post(
    '/:id/renglones/:renglonId/items',
    validate({ params: renglonParamsSchema, body: itemAltaSchema }),
    controller.crearItem,
  );
  soloMecanico.patch(
    '/:id/renglones/:renglonId/items/:itemId',
    validate({ params: itemParamsSchema, body: itemEdicionSchema }),
    controller.editarItem,
  );
  soloMecanico.delete(
    '/:id/renglones/:renglonId/items/:itemId',
    validate({ params: itemParamsSchema }),
    controller.eliminarItem,
  );
  router.use(soloMecanico);

  return router;
}
