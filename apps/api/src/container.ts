import type { Logger } from 'pino';
import { verificarBase } from './db/client';

/**
 * Composition root (docs/02 §6): instancia a mano repositorios y servicios y los inyecta por constructor.
 * Es el único archivo de la API que importa `db/client`; `app.ts` recibe todo desde acá.
 */
export function crearContenedor(logger: Logger) {
  return { logger, verificarBase };
}

export type Contenedor = ReturnType<typeof crearContenedor>;
