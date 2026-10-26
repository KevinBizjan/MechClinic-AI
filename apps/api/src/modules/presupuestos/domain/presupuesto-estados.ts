import type { DecisionRenglon, EstadoPresupuesto } from '@taller/shared';

/**
 * Máquina de estados del presupuesto (docs/03 §7.3). A diferencia de la OT, "responder" no tiene un único
 * destino fijo por comando: se deriva de las decisiones por renglón (ver `derivarEstadoRespuesta` abajo), por
 * eso acá se expone el chequeo origen→destino en lugar de un `siguienteEstado(estado, accion)`.
 */
const TRANSICIONES: Readonly<Record<EstadoPresupuesto, readonly EstadoPresupuesto[]>> = {
  BORRADOR: ['EMITIDO', 'ANULADO'],
  EMITIDO: ['APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO', 'VENCIDO', 'ANULADO'],
  APROBADO: [],
  APROBADO_PARCIAL: [],
  RECHAZADO: [],
  VENCIDO: [],
  ANULADO: [],
};

/** true si la máquina permite pasar de `origen` a `destino`; el servicio decide el 422 si no (REGLA_VIOLADA). */
export function puedeTransicionarPresupuesto(origen: EstadoPresupuesto, destino: EstadoPresupuesto): boolean {
  return TRANSICIONES[origen].includes(destino);
}

/** Decisión final de un renglón al responder: PR-2 no admite dejar un renglón en PENDIENTE. */
export type DecisionFinal = Exclude<DecisionRenglon, 'PENDIENTE'>;

/**
 * Deriva el estado del presupuesto a partir de la decisión de CADA renglón pendiente (PR-2): todos aprobados →
 * APROBADO, todos rechazados → RECHAZADO, mezcla → APROBADO_PARCIAL. Nunca lo elige el llamador directamente.
 * Precondición: al menos una decisión — la garantiza el endpoint (400 si falta algún renglón), no el dominio.
 */
export function derivarEstadoRespuesta(decisiones: readonly DecisionFinal[]): EstadoPresupuesto {
  if (decisiones.length === 0) {
    throw new Error('derivarEstadoRespuesta requiere al menos una decisión.');
  }
  const hayAprobado = decisiones.includes('APROBADO');
  const hayRechazado = decisiones.includes('RECHAZADO');
  if (hayAprobado && hayRechazado) return 'APROBADO_PARCIAL';
  return hayAprobado ? 'APROBADO' : 'RECHAZADO';
}
