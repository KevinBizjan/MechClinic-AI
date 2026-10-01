import {
  accesoWebSchema,
  clienteAltaSchema,
  clienteEdicionSchema,
  idParamsSchema,
  listarClientesQuerySchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { ClientesController } from './clientes.controller';

/** /api/v1/clientes (docs/02 §10.2, RF1): alta/edición ADMIN; lectura ADMIN y MECANICO; CLIENTE sólo lo propio. */
export function crearRutasClientes(controller: ClientesController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  // GET /:id y /:id/vehiculos: cualquier rol autenticado; el servicio decide 404 si un CLIENTE pide un id ajeno.
  router.get('/:id', validate({ params: idParamsSchema }), controller.obtener);
  router.get('/:id/vehiculos', validate({ params: idParamsSchema }), controller.vehiculos);

  // Encadenar requireRole + validate + controller en un mismo router.METHOD() rompe la inferencia de
  // sobrecargas de Express (cada handler narrowea el Request a un tipo distinto); por eso el rol se aplica
  // en sub-routers con router.use(), como ya hace usuarios.routes.ts para el suyo (un único rol).
  const lectura = Router();
  lectura.use(requireRole('ADMIN', 'MECANICO'));
  lectura.get('/', validate({ query: listarClientesQuerySchema }), controller.listar);
  router.use(lectura);

  const escritura = Router();
  escritura.use(requireRole('ADMIN'));
  escritura.post('/', validate({ body: clienteAltaSchema }), controller.crear);
  escritura.patch(
    '/:id',
    validate({ params: idParamsSchema, body: clienteEdicionSchema }),
    controller.editar,
  );
  escritura.post(
    '/:id/acceso-web',
    validate({ params: idParamsSchema, body: accesoWebSchema }),
    controller.habilitarAccesoWeb,
  );
  router.use(escritura);

  return router;
}
