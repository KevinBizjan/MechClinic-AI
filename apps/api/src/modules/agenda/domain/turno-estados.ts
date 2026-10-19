import type { EstadoTurno } from '@taller/shared';

// Espejo del WHERE de ex_turno_sin_superposicion (docs/03 §3): sólo estos turnos ocupan su puesto.
export const ESTADOS_QUE_OCUPAN_PUESTO = [
  'PRE_RESERVADO',
  'CONFIRMADO',
  'INGRESADO',
] as const satisfies readonly EstadoTurno[];
