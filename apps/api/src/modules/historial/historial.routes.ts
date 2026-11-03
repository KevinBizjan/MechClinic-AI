import { idParamsSchema } from '@taller/shared';
import { type RequestHandler, Router } from 'express';
import { validate } from '../../shared/http/validate';
import type { HistorialController } from './historial.controller';

/**
 * Se monta en `/api/v1/vehiculos`, ANTES del router de vehículos: ése termina en un `requireRole('ADMIN')` sin ruta
 * que bloquearía con 403 a un MECANICO o un CLIENTE antes de llegar acá. Cualquier rol autenticado puede pedir el
 * historial; el servicio responde 404 si un CLIENTE pide un vehículo que no es suyo (docs/requisitos/03 §2).
 */
export function crearRutasHistorial(controller: HistorialController, authenticate: RequestHandler): Router {
  const router = Router();

  router.use(authenticate);
  router.get('/:id/historial', validate({ params: idParamsSchema }), controller.obtener);
  router.get('/:id/historial.pdf', validate({ params: idParamsSchema }), controller.descargarPdf);
  router.get('/:id/proximos-servicios', validate({ params: idParamsSchema }), controller.proximosServicios);

  return router;
}
