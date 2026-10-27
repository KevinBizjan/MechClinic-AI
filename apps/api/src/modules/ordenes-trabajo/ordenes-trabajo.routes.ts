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
 * /api/v1/ordenes-trabajo (docs/requisitos/02 §3): el detalle por id y el listado los puede pedir cualquier rol
 * autenticado (un CLIENTE sólo ve las suyas: lo decide el servicio, M5-P8 `/cliente/ordenes`); el estado del
 * motor es del taller (ADMIN, MECANICO); pausar/reanudar/finalizar/presupuestar son de MECANICO; recepción,
 * entregar y cancelar, de ADMIN.
 *
 * MECANICO-only y ADMIN-only no pueden compartir un único sub-router con `requireRole` en un `.use()` sin
 * ruta: ambos grupos son excluyentes entre sí, y el primero que aparezca bloquearía con un 403 al rol que
 * necesita llegar al segundo (su `.use()` corre para cualquier método/ruta que llegue al sub-router, no sólo
 * para las rutas que declara). Por eso cada uno va con `requireRole` en un `.use(ruta, …)` acotado a su propia
 * ruta — nunca junto con `validate`/el controlador en la misma llamada, que rompe la inferencia de sobrecargas
 * de Express (ver la nota de clientes.routes.ts).
 */
export function crearRutasOrdenesTrabajo(
  controller: OrdenesTrabajoController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);
  // Mismo acceso que `/:id` (docs/02 §9.4): el PDF reusa la propiedad que ya valida `OrdenesTrabajoService.obtener`.
  router.get('/:id/pdf', validate({ params: idParamsSchema }), controller.descargarPdf);
  // Tablero del taller o "mis órdenes" del cliente, según el rol (lo decide el servicio).
  router.get('/', validate({ query: listarOrdenesTrabajoQuerySchema }), controller.listar);

  const soloTaller = Router();
  soloTaller.use(requireRole('ADMIN', 'MECANICO'));
  soloTaller.put(
    '/:id/estado-motor',
    validate({ params: idParamsSchema, body: estadoMotorAltaSchema }),
    controller.actualizarEstadoMotor,
  );
  router.use(soloTaller);

  router.use('/:id/presupuestos', requireRole('MECANICO'));
  router.post('/:id/presupuestos', validate({ params: idParamsSchema }), controller.crearPresupuesto);

  router.use('/:id/pausar-espera-repuestos', requireRole('MECANICO'));
  router.post(
    '/:id/pausar-espera-repuestos',
    validate({ params: idParamsSchema, body: pausarEsperaRepuestosSchema }),
    controller.pausar,
  );

  router.use('/:id/reanudar', requireRole('MECANICO'));
  router.post('/:id/reanudar', validate({ params: idParamsSchema }), controller.reanudar);

  router.use('/:id/finalizar', requireRole('MECANICO'));
  router.post('/:id/finalizar', validate({ params: idParamsSchema }), controller.finalizar);

  router.use('/:id/entregar', requireRole('ADMIN'));
  router.post('/:id/entregar', validate({ params: idParamsSchema }), controller.entregar);

  router.use('/:id/cancelar', requireRole('ADMIN'));
  router.post(
    '/:id/cancelar',
    validate({ params: idParamsSchema, body: cancelarOtSchema }),
    controller.cancelar,
  );

  // `/` no se puede acotar como las anteriores: como prefijo, calza con cualquier ruta. Va al final, donde no
  // queda nada después que pueda "tragarse" por error.
  router.use('/', requireRole('ADMIN'));
  router.post('/', validate({ body: otAltaSchema }), controller.crear);

  return router;
}
