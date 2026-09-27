import { Wrench } from 'lucide-react';
import { cn } from '@/lib/utils';

interface LogoProps {
  /**
   * `oscuro`: sobre el menú lateral, con el subtítulo. `claro`: sobre fondo blanco, sólo el nombre.
   * `icono`: sólo el cuadro de 34 px (cabecera móvil, design-tokens §8).
   */
  variante?: 'oscuro' | 'claro' | 'icono';
  className?: string;
}

export function Logo({ variante = 'oscuro', className }: LogoProps) {
  const oscuro = variante === 'oscuro';
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <span
        className={cn(
          'grid shrink-0 place-items-center rounded-control bg-brand text-white',
          oscuro ? 'size-10' : 'size-[34px]',
        )}
      >
        <Wrench className="size-5" aria-hidden="true" />
      </span>
      {variante !== 'icono' && (
        <span className="flex flex-col leading-tight">
          <span className={cn('font-display text-[19px] font-bold', oscuro ? 'text-white' : 'text-ink')}>
            MechClinic
          </span>
          {oscuro && (
            <span className="text-[11.5px] text-lateral-texto">
              Gestión de taller · <span className="font-semibold text-lateral-icono">IA</span>
            </span>
          )}
        </span>
      )}
    </div>
  );
}
