import type { EstadoOT, EstadoPresupuesto, Severidad } from '@taller/shared';

/**
 * Catálogo de eventos de dominio (docs/02 §9.3, ADR-010). Sólo llevan ids y lo que no se puede reconstruir
 * después: el suscriptor relee lo que necesite, así nunca notifica con datos viejos.
 */
export type EventoDominio =
  // Sin triaje (pedido por la web) no hay severidad.
  | { tipo: 'turno.prereservado'; turnoId: number; severidad: Severidad | null }
  | { tipo: 'turno.confirmado'; turnoId: number }
  | { tipo: 'turno.cancelado'; turnoId: number; motivo: string | null; canceladoPor: 'CLIENTE' | 'TALLER' }
  | { tipo: 'turno.reprogramado'; turnoId: number }
  | { tipo: 'triaje.derivado'; conversacionId: number }
  | { tipo: 'presupuesto.emitido'; presupuestoId: number; otId: number }
  | { tipo: 'presupuesto.respondido'; presupuestoId: number; estado: EstadoPresupuesto }
  | { tipo: 'ot.estado_cambiado'; otId: number; desde: EstadoOT; hacia: EstadoOT };

export type TipoEvento = EventoDominio['tipo'];
export type EventoDe<T extends TipoEvento> = Extract<EventoDominio, { tipo: T }>;
