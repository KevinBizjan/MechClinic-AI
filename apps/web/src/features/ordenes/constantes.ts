import type { EstadoVisibleOT } from '@taller/shared';

/** Las 5 columnas del tablero, en orden (app/ordenes-tablero.png): Entregado y Cancelada no tienen columna propia. */
export const COLUMNAS_TABLERO: EstadoVisibleOT[] = [
  'BORRADOR',
  'PRESUPUESTADO',
  'EN_REPARACION',
  'ESPERA_REPUESTOS',
  'FINALIZADO',
];
