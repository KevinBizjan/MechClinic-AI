import { horarioHabilAltaSchema, idSmallintParamsSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { HorariosHabilesController } from './horarios-habiles.controller';

/** /api/v1/horarios-habiles (docs/02 §10.2, RF4): lectura ADMIN y MECANICO; alta y baja de franjas sólo ADMIN. */
export function crearRutasHorariosHabiles(
  controller: HorariosHabilesController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  router.use(authenticate);

  const lectura = Router();
  lectura.use(requireRole('ADMIN', 'MECANICO'));
  lectura.get('/', controller.listar);
  router.use(lectura);

  const escritura = Router();
  escritura.use(requireRole('ADMIN'));
  escritura.post('/', validate({ body: horarioHabilAltaSchema }), controller.crear);
  escritura.delete('/:id', validate({ params: idSmallintParamsSchema }), controller.quitar);
  router.use(escritura);

  return router;
}
