import type { EstadoPresupuesto } from '@taller/shared';
import { cn } from '@/lib/utils';

const ETIQUETA: Record<EstadoPresupuesto, string> = {
  BORRADOR: 'Borrador',
  EMITIDO: 'Emitido',
  APROBADO: 'Aprobado',
  APROBADO_PARCIAL: 'Aprobado parcial',
  RECHAZADO: 'Rechazado',
  VENCIDO: 'Vencido',
  ANULADO: 'Anulado',
};

// Mismos tonos que `EstadoOtBadge` (design-tokens §1): un presupuesto aprobado comparte la paleta de "En
// reparación", y rechazado/vencido/anulado el gris neutro de "Borrador" (sin columna propia en el tablero).
const COLOR: Record<EstadoPresupuesto, string> = {
  BORRADOR: 'bg-ot-borrador text-ot-borrador-texto',
  EMITIDO: 'bg-ot-presupuestado text-ot-presupuestado-texto',
  APROBADO: 'bg-ot-reparacion text-ot-reparacion-texto',
  APROBADO_PARCIAL: 'bg-ot-reparacion text-ot-reparacion-texto',
  RECHAZADO: 'bg-ot-borrador text-ot-borrador-texto',
  VENCIDO: 'bg-ot-borrador text-ot-borrador-texto',
  ANULADO: 'bg-ot-borrador text-ot-borrador-texto',
};

/** Píldora con el estado de un presupuesto (app/presupuesto-borrador.png, app/presupuesto-editor.png). */
export function EstadoPresupuestoBadge({
  estado,
  className,
}: {
  estado: EstadoPresupuesto;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-6 items-center rounded-full px-2.5 text-[12px] font-semibold whitespace-nowrap',
        COLOR[estado],
        className,
      )}
    >
      {ETIQUETA[estado]}
    </span>
  );
}
