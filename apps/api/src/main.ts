import { crearApp } from './app';
import { getEnv } from './config/env';
import { crearContenedor } from './container';
import { closeDb } from './db/client';
import { iniciarJobs } from './jobs/programador';
import { crearLogger } from './shared/logger';

const ZONA_POR_DEFECTO = 'America/Argentina/Buenos_Aires';

const env = getEnv();
const logger = crearLogger(env.LOG_LEVEL);
const contenedor = crearContenedor({ env, logger });
const app = crearApp(contenedor, {
  webDistDir: env.WEB_DIST_DIR,
  origenAlmacenamiento: env.ORIGEN_ALMACENAMIENTO,
});

const servidor = app.listen(env.PORT, () => {
  logger.info({ puerto: env.PORT, entorno: env.NODE_ENV }, 'API escuchando');
});

// Los jobs corren en la zona del taller, que se lee al arrancar: si el administrador la cambia, rige tras un reinicio.
async function zonaDelTaller(): Promise<string> {
  try {
    return (await contenedor.catalogoService.obtenerConfiguracion()).zonaHoraria;
  } catch (error) {
    logger.warn({ err: error }, `No se pudo leer la zona horaria del taller: se usa ${ZONA_POR_DEFECTO}`);
    return ZONA_POR_DEFECTO;
  }
}

// Los tests ejercitan el SQL de cada job directamente: un cron vivo en el proceso sólo agregaría ruido.
const jobs =
  env.NODE_ENV === 'test' ? null : iniciarJobs(contenedor.tareas, { logger, zona: await zonaDelTaller() });

// Docker manda SIGTERM al detener el contenedor: se terminan las requests en curso, los avisos pendientes y se cierra el pool.
function cerrar(senal: NodeJS.Signals): void {
  logger.info({ senal }, 'Cerrando la API');
  servidor.close(async () => {
    try {
      await jobs?.detener();
      await contenedor.eventos.vaciar();
      await closeDb();
    } catch (error) {
      logger.error({ err: error }, 'Error al cerrar la API');
    } finally {
      process.exit(0);
    }
  });
}

process.once('SIGTERM', cerrar);
process.once('SIGINT', cerrar);
