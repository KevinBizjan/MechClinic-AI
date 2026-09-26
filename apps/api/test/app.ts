import pino from 'pino';
import { crearApp } from '../src/app';
import { getEnv } from '../src/config/env';
import { type Contenedor, crearContenedor } from '../src/container';

export function contenedorDeTest(): Contenedor {
  return crearContenedor({ env: getEnv(), logger: pino({ level: 'silent' }) });
}

/** App con el contenedor real contra `taller_test`; `cambios` reemplaza piezas (p. ej. una base que falla). */
export function appDeTest(cambios: Partial<Contenedor> = {}) {
  return crearApp({ ...contenedorDeTest(), ...cambios });
}
