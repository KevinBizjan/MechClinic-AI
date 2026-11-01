import type { EstadoConversacion } from '@taller/shared';

/** Comandos que cambian el estado de una conversación (docs/04 §4). */
export type AccionConversacion = 'COMPLETAR_TRIAJE' | 'CORREGIR' | 'RESERVAR' | 'DERIVAR' | 'ABANDONAR';

const TRANSICIONES: Record<
  AccionConversacion,
  { desde: readonly EstadoConversacion[]; hacia: EstadoConversacion }
> = {
  COMPLETAR_TRIAJE: { desde: ['ACTIVA'], hacia: 'TRIAJE_COMPLETO' },
  CORREGIR: { desde: ['TRIAJE_COMPLETO'], hacia: 'ACTIVA' },
  RESERVAR: { desde: ['TRIAJE_COMPLETO'], hacia: 'RESERVADA' },
  DERIVAR: { desde: ['ACTIVA', 'TRIAJE_COMPLETO'], hacia: 'DERIVADA' },
  ABANDONAR: { desde: ['ACTIVA', 'TRIAJE_COMPLETO'], hacia: 'ABANDONADA' },
};

/** Estado al que lleva `accion` desde `estado`, o `null` si la máquina no la permite. */
export function siguienteEstado(
  estado: EstadoConversacion,
  accion: AccionConversacion,
): EstadoConversacion | null {
  const { desde, hacia } = TRANSICIONES[accion];
  return desde.includes(estado) ? hacia : null;
}

/** Admite más mensajes del cliente: no reservó todavía ni se derivó o abandonó. */
export function conversacionAbierta(estado: EstadoConversacion): boolean {
  return estado === 'ACTIVA' || estado === 'TRIAJE_COMPLETO';
}
