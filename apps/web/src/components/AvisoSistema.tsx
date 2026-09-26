import { TriangleAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Error o aviso del sistema (design-tokens §1 "Otros"): tinta oscura con triángulo blanco, nunca rojo. */
export function AvisoSistema({ children, className }: { children: string; className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex items-start gap-3 rounded-control bg-aviso px-4 py-3 text-[14px] leading-snug text-white',
        className,
      )}
    >
      <TriangleAlert className="mt-px size-[18px] shrink-0" aria-hidden="true" />
      <p>{children}</p>
    </div>
  );
}
