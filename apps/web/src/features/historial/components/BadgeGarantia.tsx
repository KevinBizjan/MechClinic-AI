import type { EstadoGarantia } from '@taller/shared';
import { cn } from '@/lib/utils';
import { formatearDia } from '../formato';

interface BadgeGarantiaProps {
  estado: EstadoGarantia;
  venceEl: string | null;
  /** `corto`: "Garantía vigente" (móvil); por defecto agrega la fecha, como app/historial.png. */
  corto?: boolean;
  className?: string;
}

/**
 * Garantía vigente (verde azulado) o vencida (gris), design-tokens §1 "Garantía": nunca el semáforo. Con fecha dice
 * "Garantía hasta 02/01/2027" o "Garantía vencida 14/03/2026" (app/historial.png); sin fecha, sólo el estado.
 */
export function BadgeGarantia({ estado, venceEl, corto = false, className }: BadgeGarantiaProps) {
  const vigente = estado === 'VIGENTE';
  const texto =
    venceEl !== null && !corto
      ? vigente
        ? `Garantía hasta ${formatearDia(venceEl)}`
        : `Garantía vencida ${formatearDia(venceEl)}`
      : `Garantía ${vigente ? 'vigente' : 'vencida'}`;
  return (
    <span
      className={cn(
        'inline-flex h-8 items-center rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap',
        vigente
          ? 'bg-garantia-vigente text-garantia-vigente-texto'
          : 'bg-garantia-vencida text-garantia-vencida-texto',
        className,
      )}
    >
      {texto}
    </span>
  );
}
