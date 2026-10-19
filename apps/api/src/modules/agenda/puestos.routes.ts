import {
  idSmallintParamsSchema,
  listarPuestosQuerySchema,
  puestoAltaSchema,
  puestoEdicionSchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { PuestosController } from './puestos.controller';

/** /api/v1/puestos (docs/02 §10.2, RF4): lectura ADMIN y MECANICO (la grilla del taller); escritura sólo ADMIN. */
export function crearRutasPuestos(controller: PuestosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  // El rol va en sub-routers: ver la nota de clientes.routes.ts sobre la inferencia de tipos de Express.
  const lectura = Router();
  lectura.use(requireRole('ADMIN', 'MECANICO'));
  lectura.get('/', validate({ query: listarPuestosQuerySchema }), controller.listar);
  router.use(lectura);

  const escritura = Router();
  escritura.use(requireRole('ADMIN'));
  escritura.post('/', validate({ body: puestoAltaSchema }), controller.crear);
  escritura.patch(
    '/:id',
    validate({ params: idSmallintParamsSchema, body: puestoEdicionSchema }),
    controller.editar,
  );
  router.use(escritura);

  return router;
}
