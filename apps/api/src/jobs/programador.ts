import { schedule } from 'node-cron';
import type { Logger } from 'pino';
import type { TareaProgramada } from './tareas';

export interface TareaActiva {
  stop(): void | Promise<void>;
}

/** Cómo se agenda una función. Es un parámetro para que los tests no esperen al reloj de verdad. */
export type Programar = (
  expresion: string,
  funcion: () => Promise<void>,
  opciones: { timezone: string; name: string },
) => TareaActiva;

const programarConNodeCron: Programar = (expresion, funcion, opciones) =>
  schedule(expresion, funcion, opciones);

/**
 * Agenda los jobs dentro del proceso de la API (docs/02 §7.8, ADR-015). Hay una sola instancia: con varias,
 * habría que coordinarlos con `pg_try_advisory_lock` o migrarlos a `pg_cron`. Un job que falla se loguea y el
 * siguiente disparo lo reintenta; uno que sigue corriendo cuando le toca de nuevo no se solapa.
 */
export function iniciarJobs(
  tareas: TareaProgramada[],
  { logger, zona, programar = programarConNodeCron }: { logger: Logger; zona: string; programar?: Programar },
): { detener(): Promise<void> } {
  const activas = tareas.map((tarea) => {
    let corriendo = false;

    return programar(
      tarea.expresion,
      async () => {
        if (corriendo) {
          logger.warn({ job: tarea.nombre }, 'El job anterior sigue corriendo: se omite este disparo');
          return;
        }
        corriendo = true;
        try {
          const cambios = await tarea.ejecutar();
          if (cambios > 0) logger.info({ job: tarea.nombre, cambios }, 'Job ejecutado');
        } catch (error) {
          logger.error({ err: error, job: tarea.nombre }, 'Falló un job programado');
        } finally {
          corriendo = false;
        }
      },
      { timezone: zona, name: tarea.nombre },
    );
  });

  logger.info({ jobs: tareas.map((tarea) => tarea.nombre) }, 'Jobs programados');
  return {
    detener: async () => {
      await Promise.all(activas.map((activa) => activa.stop()));
    },
  };
}
