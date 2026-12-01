import type { EstadoTurno } from '@taller/shared';

// Espejo del WHERE de ex_turno_sin_superposicion (docs/03 §3): sólo estos turnos ocupan su puesto.
export const ESTADOS_QUE_OCUPAN_PUESTO = [
  'PRE_RESERVADO',
  'CONFIRMADO',
  'INGRESADO',
] as const satisfies readonly EstadoTurno[];

/** Comandos que cambian el estado de un turno (docs/03 §7.1). */
export type AccionTurno =
  | 'CONFIRMAR'
  | 'CANCELAR'
  | 'MARCAR_AUSENTE'
  | 'EXPIRAR'
  // Los dispara la OT (M5), en la misma transacción que la recepción y que el cierre.
  | 'INGRESAR'
  | 'COMPLETAR'
  | 'CANCELAR_INGRESO';

const TRANSICIONES: Record<AccionTurno, { desde: readonly EstadoTurno[]; hacia: EstadoTurno }> = {
  CONFIRMAR: { desde: ['PRE_RESERVADO'], hacia: 'CONFIRMADO' },
  CANCELAR: { desde: ['PRE_RESERVADO', 'CONFIRMADO'], hacia: 'CANCELADO' },
  MARCAR_AUSENTE: { desde: ['CONFIRMADO'], hacia: 'AUSENTE' },
  EXPIRAR: { desde: ['PRE_RESERVADO'], hacia: 'EXPIRADO' },
  INGRESAR: { desde: ['CONFIRMADO'], hacia: 'INGRESADO' },
  COMPLETAR: { desde: ['INGRESADO'], hacia: 'COMPLETADO' },
  // La OT del ingreso se cancela: el turno no puede quedar INGRESADO sin salida.
  CANCELAR_INGRESO: { desde: ['INGRESADO'], hacia: 'CANCELADO' },
};

/** Estado al que lleva `accion` desde `estado`, o `null` si la máquina no la permite. */
export function siguienteEstado(estado: EstadoTurno, accion: AccionTurno): EstadoTurno | null {
  const { desde, hacia } = TRANSICIONES[accion];
  return desde.includes(estado) ? hacia : null;
}

/** Un turno se reprograma mientras no entró al taller ni terminó: pre-reservado o confirmado. */
export function puedeReprogramarse(estado: EstadoTurno): boolean {
  return estado === 'PRE_RESERVADO' || estado === 'CONFIRMADO';
}
