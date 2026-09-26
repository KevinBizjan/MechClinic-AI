import { Router } from 'express';
import { AppError } from '../errors/app-error';

/** Liveness y readiness para los healthchecks de Docker (docs/02 §7.7). */
export function crearRutasSalud(verificarBase: () => Promise<void>): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  router.get('/ready', async (req, res) => {
    try {
      await verificarBase();
    } catch (error) {
      // Estas rutas no se autologuean: sin este log, la caída de la base no quedaría registrada.
      req.log.error({ err: error }, 'La base de datos no responde');
      throw new AppError(503, 'BD_NO_DISPONIBLE', 'La base de datos no responde.');
    }
    res.json({ status: 'ok' });
  });

  return router;
}
