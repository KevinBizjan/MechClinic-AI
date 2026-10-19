import {
  cancelarTurnoSchema,
  idParamsSchema,
  listarTurnosQuerySchema,
  reprogramarTurnoSchema,
  turnoAltaSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { TurnosController } from './turnos.controller';

/**
 * /api/v1/turnos (docs/02 §10.2, RF4): lectura para cualquier rol (un CLIENTE sólo ve los suyos: lo decide el
 * servicio); alta y cancelación, ADMIN o CLIENTE; el resto de los comandos, sólo ADMIN.
 */
export function crearRutasTurnos(controller: TurnosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get('/', validate({ query: listarTurnosQuerySchema }), controller.listar);
  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);

  // El rol va en sub-routers, de los más permisivos a los más estrictos: ver la nota de clientes.routes.ts.
  const adminOCliente = Router();
  adminOCliente.use(requireRole('ADMIN', 'CLIENTE'));
  adminOCliente.post('/', validate({ body: turnoAltaSchema }), controller.crear);
  adminOCliente.post(
    '/:id/cancelar',
    validate({ params: idParamsSchema, body: cancelarTurnoSchema }),
    controller.cancelar,
  );
  router.use(adminOCliente);

  const soloAdmin = Router();
  soloAdmin.use(requireRole('ADMIN'));
  soloAdmin.post('/:id/confirmar', validate({ params: idParamsSchema }), controller.confirmar);
  soloAdmin.post('/:id/marcar-ausente', validate({ params: idParamsSchema }), controller.marcarAusente);
  soloAdmin.post(
    '/:id/reprogramar',
    validate({ params: idParamsSchema, body: reprogramarTurnoSchema }),
    controller.reprogramar,
  );
  router.use(soloAdmin);

  return router;
}
