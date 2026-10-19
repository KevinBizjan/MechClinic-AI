import type { EstadoTurno } from '@taller/shared';
import { cn } from '@/lib/utils';

export const ETIQUETA_ESTADO_TURNO: Record<EstadoTurno, string> = {
  PRE_RESERVADO: 'Pre-reservado',
  CONFIRMADO: 'Confirmado',
  INGRESADO: 'Ingresado',
  COMPLETADO: 'Completado',
  CANCELADO: 'Cancelado',
  AUSENTE: 'Ausente',
  EXPIRADO: 'Expirado',
};

// Paleta de "Estados de turno" de design-tokens §1. Pre-reservado y expirado van con borde punteado: lo que no
// ocupa firme el lugar. Cancelado y ausente no tienen color propio en el diseño: usan el del turno ya cerrado.
const COLORES_DEL_ESTADO: Record<EstadoTurno, string> = {
  PRE_RESERVADO:
    'border-[1.5px] border-dashed border-turno-prereservado-borde bg-turno-prereservado text-turno-prereservado-texto',
  CONFIRMADO: 'border border-turno-confirmado-borde bg-turno-confirmado text-turno-confirmado-texto',
  INGRESADO: 'border border-turno-ingresado-borde bg-turno-ingresado text-turno-ingresado-texto',
  COMPLETADO: 'border border-turno-completado-borde bg-turno-completado text-turno-completado-texto',
  CANCELADO: 'border border-turno-completado-borde bg-turno-completado text-turno-completado-texto',
  AUSENTE: 'border border-turno-completado-borde bg-turno-completado text-turno-completado-texto',
  EXPIRADO:
    'border-[1.5px] border-dashed border-turno-expirado-borde bg-turno-expirado text-turno-expirado-texto',
};

/** Colores de un bloque (la grilla) o una tarjeta (la lista) de turno según su estado. */
export const coloresDelEstadoDeTurno = (estado: EstadoTurno): string => COLORES_DEL_ESTADO[estado];

/** Píldora con el estado de un turno (docs/02 §6, `EstadoBadge`); el texto siempre dice el estado, no sólo el color. */
export function EstadoTurnoBadge({ estado, className }: { estado: EstadoTurno; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap',
        COLORES_DEL_ESTADO[estado],
        className,
      )}
    >
      {ETIQUETA_ESTADO_TURNO[estado]}
    </span>
  );
}
