import {
  buscarPorPatenteQuerySchema,
  idParamsSchema,
  transferenciaSchema,
  vehiculoAltaSchema,
  vehiculoEdicionSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { VehiculosController } from './vehiculos.controller';

/**
 * /api/v1/vehiculos (docs/02 §10.2, RF1): lectura para cualquier rol autenticado (el servicio decide 404 si
 * un CLIENTE pide uno ajeno); alta ADMIN o CLIENTE (autoservicio, V-6); edición y transferencia sólo ADMIN.
 */
export function crearRutasVehiculos(controller: VehiculosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: buscarPorPatenteQuerySchema }), controller.buscarPorPatente);
  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);

  // requireRole + validate + controller en una misma llamada rompe la inferencia de sobrecargas de Express
  // (cada handler narrowea el Request a un tipo distinto): el rol se aplica en sub-routers con .use(),
  // igual que en clientes.routes.ts.
  const alta = Router();
  alta.use(requireRole('ADMIN', 'CLIENTE'));
  alta.post('/', validate({ body: vehiculoAltaSchema }), controller.crear);
  router.use(alta);

  const soloAdmin = Router();
  soloAdmin.use(requireRole('ADMIN'));
  soloAdmin.patch(
    '/:id',
    validate({ params: idParamsSchema, body: vehiculoEdicionSchema }),
    controller.editar,
  );
  soloAdmin.post(
    '/:id/transferir',
    validate({ params: idParamsSchema, body: transferenciaSchema }),
    controller.transferir,
  );
  router.use(soloAdmin);

  return router;
}
