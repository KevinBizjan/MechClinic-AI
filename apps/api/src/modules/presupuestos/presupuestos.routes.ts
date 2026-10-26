import {
  idParamsSchema,
  itemAltaSchema,
  itemEdicionSchema,
  itemParamsSchema,
  renglonAltaSchema,
  renglonEdicionSchema,
  renglonParamsSchema,
  respuestaPresupuestoSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { PresupuestosController } from './presupuestos.controller';

/**
 * /api/v1/presupuestos (docs/requisitos/02 §3): la lectura es del taller (ADMIN, MECANICO) o del CLIENTE dueño
 * (M5-P8); el editor de renglones e ítems, sólo mientras el presupuesto esté BORRADOR (PR-1), y emitir son de
 * MECANICO; anular es de MECANICO o ADMIN; responder es del CLIENTE dueño o del ADMIN (nota telefónica
 * obligatoria), M5-P5.
 *
 * Cada `requireRole` va en su propio `router.use(ruta, …)`, nunca en el `.use()` sin ruta de un sub-router (ese
 * corre para cualquier método/ruta que llegue, no sólo para las que declara) ni junto con `validate`/el
 * controlador en la misma llamada (rompe la inferencia de sobrecargas de Express) — ver ordenes-trabajo.routes.ts.
 * `/:id` sola, como prefijo, calza con cualquier ruta de este router: va al final, donde no queda nada después
 * que pueda "tragarse" por error (ningún rol de los grupos anteriores es subconjunto de otro, así que no se
 * puede confiar en que el que venga antes "deje pasar" al que sigue).
 */
export function crearRutasPresupuestos(
  controller: PresupuestosController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  router.use('/:id/renglones', requireRole('MECANICO'));
  router.post(
    '/:id/renglones',
    validate({ params: idParamsSchema, body: renglonAltaSchema }),
    controller.crearRenglon,
  );
  router.patch(
    '/:id/renglones/:renglonId',
    validate({ params: renglonParamsSchema, body: renglonEdicionSchema }),
    controller.editarRenglon,
  );
  router.delete(
    '/:id/renglones/:renglonId',
    validate({ params: renglonParamsSchema }),
    controller.eliminarRenglon,
  );
  router.post(
    '/:id/renglones/:renglonId/items',
    validate({ params: renglonParamsSchema, body: itemAltaSchema }),
    controller.crearItem,
  );
  router.patch(
    '/:id/renglones/:renglonId/items/:itemId',
    validate({ params: itemParamsSchema, body: itemEdicionSchema }),
    controller.editarItem,
  );
  router.delete(
    '/:id/renglones/:renglonId/items/:itemId',
    validate({ params: itemParamsSchema }),
    controller.eliminarItem,
  );

  router.use('/:id/emitir', requireRole('MECANICO'));
  router.post('/:id/emitir', validate({ params: idParamsSchema }), controller.emitir);

  router.use('/:id/anular', requireRole('MECANICO', 'ADMIN'));
  router.post('/:id/anular', validate({ params: idParamsSchema }), controller.anular);

  router.use('/:id/respuesta', requireRole('CLIENTE', 'ADMIN'));
  router.post(
    '/:id/respuesta',
    validate({ params: idParamsSchema, body: respuestaPresupuestoSchema }),
    controller.responder,
  );

  // Mismo acceso que `/:id` (docs/02 §9.4): el PDF reusa la propiedad que ya valida `propietarioDePresupuesto`.
  router.use('/:id/pdf', requireRole('ADMIN', 'MECANICO', 'CLIENTE'));
  router.get('/:id/pdf', validate({ params: idParamsSchema }), controller.descargarPdf);

  // El CLIENTE sólo llega hasta acá si es dueño (ownership por servicio, CLAUDE.md §6): el controlador la
  // valida vía GestorRespuestaPresupuesto.propietarioDePresupuesto antes de responder.
  router.use('/:id', requireRole('ADMIN', 'MECANICO', 'CLIENTE'));
  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);

  return router;
}
