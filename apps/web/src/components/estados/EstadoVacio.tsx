import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

interface EstadoVacioProps {
  icono: LucideIcon;
  titulo: string;
  texto: string;
  /** La acción real que resuelve el vacío. Sin acción disponible, no se muestra ningún botón. */
  acciones?: ReactNode;
}

/** Estado vacío de design-tokens §4 (estados/*-vacio.png): icono, causa y una acción sugerida. */
export function EstadoVacio({ icono: Icono, titulo, texto, acciones }: EstadoVacioProps) {
  return (
    <section className="flex flex-col items-center px-4 py-16 text-center">
      <span className="grid size-[88px] place-items-center rounded-panel border-[1.5px] border-dashed border-line-input bg-surface">
        <Icono className="size-8 text-ink-3" aria-hidden="true" />
      </span>
      <h2 className="mt-5 font-display text-xl font-semibold text-ink">{titulo}</h2>
      <p className="mt-2 max-w-[440px] text-[13.5px] leading-relaxed text-ink-2">{texto}</p>
      {acciones && <div className="mt-5 flex flex-wrap justify-center gap-2.5">{acciones}</div>}
    </section>
  );
}
