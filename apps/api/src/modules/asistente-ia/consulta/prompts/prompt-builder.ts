import { EJEMPLOS_FEW_SHOT_INTENCION, INSTRUCCION_INTENCION, INSTRUCCION_REDACCION } from './consulta.v1';

const serializarEjemplos = (): string =>
  EJEMPLOS_FEW_SHOT_INTENCION.map(
    (ejemplo, i) =>
      `Ejemplo ${i + 1}:\nCliente: "${ejemplo.entrada}"\nRespuesta: ${JSON.stringify(ejemplo.salida)}`,
  ).join('\n\n');

/** Paso 1 (docs/requisitos/04 §3): nunca recibe nada del cliente más que su mensaje, que va en el historial. */
export function construirSystemInstructionIntencion(): string {
  return `${INSTRUCCION_INTENCION}\n\nEjemplos:\n${serializarEjemplos()}`;
}

/**
 * Paso 2: `filas` son sólo datos técnicos ya autorizados por el backend (fecha, km, descripción de un
 * servicio, o una sugerencia de mantenimiento) — nunca nombre, documento, teléfono ni email del cliente, y
 * nunca de otro vehículo que el que ya resolvió la conversación (CLAUDE.md §6).
 */
export function construirSystemInstructionRedaccion(pregunta: string, filas: readonly unknown[]): string {
  return `${INSTRUCCION_REDACCION}\n\nPregunta del cliente: "${pregunta}"\nDatos autorizados: ${JSON.stringify(filas)}`;
}
