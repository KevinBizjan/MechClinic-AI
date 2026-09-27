import { crearApp } from './app';
import { getEnv } from './config/env';
import { crearContenedor } from './container';
import { closeDb } from './db/client';
import { crearLogger } from './shared/logger';

const env = getEnv();
const logger = crearLogger(env.LOG_LEVEL);
const app = crearApp(crearContenedor({ env, logger }));

const servidor = app.listen(env.PORT, () => {
  logger.info({ puerto: env.PORT, entorno: env.NODE_ENV }, 'API escuchando');
});

// Docker manda SIGTERM al detener el contenedor: se terminan las requests en curso y se cierra el pool.
function cerrar(senal: NodeJS.Signals): void {
  logger.info({ senal }, 'Cerrando la API');
  servidor.close(() => {
    closeDb()
      .catch((error: unknown) => logger.error({ err: error }, 'Error al cerrar el pool de la base'))
      .finally(() => process.exit(0));
  });
}

process.once('SIGTERM', cerrar);
process.once('SIGINT', cerrar);
