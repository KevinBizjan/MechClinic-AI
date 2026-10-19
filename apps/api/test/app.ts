import pino from 'pino';
import { crearApp } from '../src/app';
import { getEnv } from '../src/config/env';
import { type Contenedor, crearContenedor } from '../src/container';

export function contenedorDeTest(reloj?: () => Date): Contenedor {
  return crearContenedor({ env: getEnv(), logger: pino({ level: 'silent' }), reloj });
}

/**
 * App con el contenedor real contra `taller_test`; `cambios` reemplaza piezas (p. ej. una base que falla) y
 * `reloj` fija el "ahora" de la agenda.
 */
export function appDeTest(cambios: Partial<Contenedor> = {}, reloj?: () => Date) {
  return crearApp({ ...contenedorDeTest(reloj), ...cambios });
}
