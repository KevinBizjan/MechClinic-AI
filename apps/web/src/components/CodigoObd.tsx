import { cn } from '@/lib/utils';

/** Código OBD-II, o "Sin códigos" (design-tokens §4): mono, fondo ink, texto blanco. */
export function CodigoObd({ codigo, className }: { codigo: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-[7px] bg-ink px-2 py-[3px] font-mono text-[12px] font-semibold text-white',
        className,
      )}
    >
      {codigo}
    </span>
  );
}
