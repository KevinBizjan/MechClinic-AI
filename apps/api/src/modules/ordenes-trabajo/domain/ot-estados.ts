import type { EstadoOT } from '@taller/shared';

/**
 * Comandos que cambian el estado de la OT (docs/03 §7.2, docs/requisitos/02 §3). ESPERA_REPUESTOS es una
 * sub-fase de EN_REPARACION (ADR-016): sólo se entra y se sale hacia/desde EN_REPARACION, nunca directo a
 * FINALIZADO (OT-3). Salida a CANCELADA sólo desde PENDIENTE (OT-1).
 */
export type AccionOT =
  // Lo dispara el presupuesto (M5-P5), en la misma transacción que su respuesta aprobada (OT-2).
  'APROBAR_PRESUPUESTO' | 'PAUSAR_ESPERA_REPUESTOS' | 'REANUDAR' | 'FINALIZAR' | 'ENTREGAR' | 'CANCELAR';

const TRANSICIONES: Record<AccionOT, { desde: readonly EstadoOT[]; hacia: EstadoOT }> = {
  APROBAR_PRESUPUESTO: { desde: ['PENDIENTE'], hacia: 'EN_REPARACION' },
  CANCELAR: { desde: ['PENDIENTE'], hacia: 'CANCELADA' },
  PAUSAR_ESPERA_REPUESTOS: { desde: ['EN_REPARACION'], hacia: 'ESPERA_REPUESTOS' },
  REANUDAR: { desde: ['ESPERA_REPUESTOS'], hacia: 'EN_REPARACION' },
  FINALIZAR: { desde: ['EN_REPARACION'], hacia: 'FINALIZADO' },
  ENTREGAR: { desde: ['FINALIZADO'], hacia: 'ENTREGADO' },
};

/** Estado al que lleva `accion` desde `estado`, o `null` si la máquina no la permite (OT-1). */
export function siguienteEstadoOT(estado: EstadoOT, accion: AccionOT): EstadoOT | null {
  const { desde, hacia } = TRANSICIONES[accion];
  return desde.includes(estado) ? hacia : null;
}
