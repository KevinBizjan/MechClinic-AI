import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface TarjetaConfigProps {
  titulo: string;
  subtitulo?: string;
  /** Botón del encabezado ("+ Puesto"). */
  accion?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** Tarjeta de la pantalla de configuración (app/config.png): título de 17 px, subtítulo y una acción a la derecha. */
export function TarjetaConfig({ titulo, subtitulo, accion, className, children }: TarjetaConfigProps) {
  return (
    <section
      aria-label={titulo}
      className={cn(
        'flex min-w-0 flex-col rounded-card border border-line bg-surface p-5 shadow-card',
        className,
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[17px] font-semibold text-ink">{titulo}</h2>
          {subtitulo && <p className="mt-1 text-[13px] text-ink-2">{subtitulo}</p>}
        </div>
        {accion}
      </header>
      <div className="mt-4 flex-1">{children}</div>
    </section>
  );
}
