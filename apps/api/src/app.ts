import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import type { Contenedor } from './container';
import { errorHandler, rutaNoEncontrada } from './shared/http/error-handler';
import { crearRutasSalud } from './shared/http/salud';
import { crearLoggerHttp } from './shared/logger';

/** Arma Express en el orden de docs/02 §7.1. No importa `db/client`: todo llega por el contenedor. */
export function crearApp(contenedor: Contenedor): Express {
  const app = express();

  app.use(helmet());
  app.use(crearLoggerHttp(contenedor.logger));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', crearRutasSalud(contenedor.verificarBase));

  const v1 = Router();
  app.use('/api/v1', v1);

  app.use(rutaNoEncontrada);
  app.use(errorHandler);
  return app;
}
