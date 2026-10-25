import type { EstadoVisibleOT } from '@taller/shared';
import { cn } from '@/lib/utils';

export const ETIQUETA_ESTADO_VISIBLE_OT: Record<EstadoVisibleOT, string> = {
  BORRADOR: 'Borrador',
  PRESUPUESTADO: 'Presupuestado',
  EN_REPARACION: 'En reparación',
  ESPERA_REPUESTOS: 'Espera de repuestos',
  FINALIZADO: 'Finalizado',
  ENTREGADO: 'Entregado',
  CANCELADA: 'Cancelada',
  RECHAZADO: 'Rechazado',
};

// Paleta de "Estados de orden de trabajo" de design-tokens §1. Cancelada y rechazado no tienen color propio en
// el diseño (no tienen columna en el tablero): usan el mismo gris neutro que Borrador.
const COLORES_DEL_ESTADO: Record<EstadoVisibleOT, string> = {
  BORRADOR: 'bg-ot-borrador text-ot-borrador-texto',
  PRESUPUESTADO: 'bg-ot-presupuestado text-ot-presupuestado-texto',
  EN_REPARACION: 'bg-ot-reparacion text-ot-reparacion-texto',
  ESPERA_REPUESTOS: 'bg-ot-repuestos text-ot-repuestos-texto',
  FINALIZADO: 'bg-ot-finalizado text-ot-finalizado-texto',
  ENTREGADO: 'bg-ot-entregado text-ot-entregado-texto',
  CANCELADA: 'bg-ot-borrador text-ot-borrador-texto',
  RECHAZADO: 'bg-ot-borrador text-ot-borrador-texto',
};

const PUNTO_DEL_ESTADO: Record<EstadoVisibleOT, string> = {
  BORRADOR: 'bg-ot-borrador-punto',
  PRESUPUESTADO: 'bg-ot-presupuestado-punto',
  EN_REPARACION: 'bg-ot-reparacion-punto',
  ESPERA_REPUESTOS: 'bg-ot-repuestos-punto',
  FINALIZADO: 'bg-ot-finalizado-punto',
  ENTREGADO: 'bg-ot-entregado-punto',
  CANCELADA: 'bg-ot-borrador-punto',
  RECHAZADO: 'bg-ot-borrador-punto',
};

/** Píldora con el estado visible de una OT (docs/02 §6, `EstadoBadge`); el texto siempre dice el estado. */
export function EstadoOtBadge({ estado, className }: { estado: EstadoVisibleOT; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap',
        COLORES_DEL_ESTADO[estado],
        className,
      )}
    >
      {ETIQUETA_ESTADO_VISIBLE_OT[estado]}
    </span>
  );
}

/** Sólo el punto de color, para la cabecera de una columna del tablero (app/ordenes-tablero.png). */
export function PuntoEstadoOt({ estado, className }: { estado: EstadoVisibleOT; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-2 rounded-full', PUNTO_DEL_ESTADO[estado], className)}
    />
  );
}
