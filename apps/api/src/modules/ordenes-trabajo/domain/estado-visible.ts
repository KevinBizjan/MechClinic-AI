import type { EstadoOT, EstadoPresupuesto, EstadoVisibleOT } from '@taller/shared';

/** Lo mínimo del presupuesto en curso de la OT que necesita la proyección. */
export interface PresupuestoVigente {
  estado: EstadoPresupuesto;
}

/**
 * Proyección de 7 pasos para el tablero y la vista del cliente (docs/requisitos/02 §2, ADR-017): combina
 * `ordenes_trabajo.estado` con el presupuesto en curso de la OT, sin fusionar ambas tablas (ADR-007/008). No se
 * almacena (ADR-009).
 */
export function estadoVisibleOT(
  ot: { estado: EstadoOT },
  presupuestoVigente: PresupuestoVigente | null,
): EstadoVisibleOT {
  if (ot.estado === 'CANCELADA') {
    return presupuestoVigente?.estado === 'RECHAZADO' ? 'RECHAZADO' : 'CANCELADA';
  }
  if (ot.estado === 'ENTREGADO') return 'ENTREGADO';
  if (ot.estado === 'FINALIZADO') return 'FINALIZADO';
  if (ot.estado === 'ESPERA_REPUESTOS') return 'ESPERA_REPUESTOS';
  if (ot.estado === 'EN_REPARACION') return 'EN_REPARACION';
  // ot.estado === 'PENDIENTE':
  if (!presupuestoVigente || presupuestoVigente.estado === 'BORRADOR') return 'BORRADOR';
  if (presupuestoVigente.estado === 'EMITIDO') return 'PRESUPUESTADO';
  return 'BORRADOR'; // caso transitorio: recién aprobado, la propia transacción ya movió la OT a EN_REPARACION
}
