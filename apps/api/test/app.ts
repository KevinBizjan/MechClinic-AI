import pino from 'pino';
import { crearApp, type OpcionesApp } from '../src/app';
import { getEnv } from '../src/config/env';
import { type Contenedor, crearContenedor } from '../src/container';
import type { Mailer } from '../src/modules/notificaciones/mailer';
import type { EventBus } from '../src/shared/events';
import { MemoryStorageClient, type StorageClient } from '../src/shared/storage';
import { MailerEnMemoria } from './correo';

const buses: EventBus[] = [];

/**
 * Contenedor real contra `taller_test`, con el correo en memoria: ningún test necesita un servidor SMTP. Se anota su
 * bus para poder esperar los avisos en vuelo al terminar cada test (`esperarAvisosPendientes`).
 */
export function contenedorDeTest(
  reloj?: () => Date,
  mailer: Mailer = new MailerEnMemoria(),
  storage: StorageClient = new MemoryStorageClient(),
): Contenedor {
  const contenedor = crearContenedor({
    env: getEnv(),
    logger: pino({ level: 'silent' }),
    reloj,
    mailer,
    storage,
  });
  buses.push(contenedor.eventos);
  return contenedor;
}

/**
 * Los avisos se publican sin esperarlos: un test que termina antes de que acaben dejaría suscriptores leyendo y
 * escribiendo cuando ya corrió el TRUNCATE del test siguiente, o contra el pool cerrado. Corre después de cada test.
 */
export async function esperarAvisosPendientes(): Promise<void> {
  await Promise.all(buses.splice(0).map((bus) => bus.vaciar()));
}

/**
 * App con el contenedor real contra `taller_test`; `cambios` reemplaza piezas (p. ej. una base que falla) y
 * `reloj` fija el "ahora" de la agenda.
 */
export function appDeTest(cambios: Partial<Contenedor> = {}, reloj?: () => Date, opciones?: OpcionesApp) {
  return crearApp({ ...contenedorDeTest(reloj), ...cambios }, opciones);
}

/**
 * Lo mismo, pero devolviendo el contenedor y el correo para poder esperar los avisos (`contenedor.eventos.vaciar()`)
 * y mirar qué se envió.
 */
export function entornoDeTest(
  reloj?: () => Date,
  storage: MemoryStorageClient = new MemoryStorageClient(reloj),
) {
  const correos = new MailerEnMemoria();
  const contenedor = contenedorDeTest(reloj, correos, storage);
  return { app: crearApp(contenedor), contenedor, correos, storage };
}
