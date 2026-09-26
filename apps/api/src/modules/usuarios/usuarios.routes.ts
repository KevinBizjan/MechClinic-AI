import {
  empleadoAltaSchema,
  empleadoEdicionSchema,
  idParamsSchema,
  listarEmpleadosQuerySchema,
} from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { requireRole } from '../../shared/http/autenticacion';
import { validate } from '../../shared/http/validate';
import type { UsuariosController } from './usuarios.controller';

/** /api/v1/usuarios (docs/02 §10.2): gestión de empleados, sólo ADMIN (RF7). */
export function crearRutasUsuarios(controller: UsuariosController, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate, requireRole('ADMIN'));

  const conId = validate({ params: idParamsSchema });
  router.get('/', validate({ query: listarEmpleadosQuerySchema }), controller.listar);
  router.post('/', validate({ body: empleadoAltaSchema }), controller.crear);
  router.get('/:id', conId, controller.obtener);
  router.patch('/:id', validate({ params: idParamsSchema, body: empleadoEdicionSchema }), controller.editar);
  router.post('/:id/desactivar', conId, controller.desactivar);
  router.post('/:id/reactivar', conId, controller.reactivar);
  router.post('/:id/restablecer-password', conId, controller.restablecerPassword);
  return router;
}
