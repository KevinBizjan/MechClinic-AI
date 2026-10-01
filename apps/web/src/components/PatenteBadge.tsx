import { cn } from '@/lib/utils';

interface PatenteBadgeProps {
  patente: string;
  className?: string;
}

/** Patente (design-tokens §4): mono 600, borde 1,5 px ink, radio 7, fondo blanco. */
export function PatenteBadge({ patente, className }: PatenteBadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex rounded-[7px] border-[1.5px] border-ink bg-surface px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-[.06em] text-ink',
        className,
      )}
    >
      {patente}
    </span>
  );
}
