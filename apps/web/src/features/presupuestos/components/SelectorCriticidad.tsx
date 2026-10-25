import { CRITICIDADES, type Criticidad } from '@taller/shared';
import { useId } from 'react';
import { CRITICIDAD_INFO } from '@/components/Semaforo';
import { cn } from '@/lib/utils';

interface SelectorCriticidadProps {
  value: Criticidad | null;
  onChange: (criticidad: Criticidad) => void;
  disabled?: boolean;
}

/**
 * Los 3 botones de criticidad de un renglón (app/presupuesto-borrador.png "Criticidad"): la elige siempre el
 * mecánico (PR-3) — el asistente de IA nunca la propone (docs/04 IA-1). `input[type=radio]` + `label`
 * (semántico de verdad, CLAUDE.md §7 accesibilidad), con el input oculto visualmente pero no del lector ni
 * del foco de teclado.
 */
export function SelectorCriticidad({ value, onChange, disabled }: SelectorCriticidadProps) {
  const grupo = useId();
  return (
    <div role="radiogroup" aria-label="Criticidad" className="flex flex-wrap gap-2">
      {CRITICIDADES.map((criticidad) => {
        const info = CRITICIDAD_INFO[criticidad];
        const activo = value === criticidad;
        const inputId = `${grupo}-${criticidad}`;
        return (
          <div key={criticidad}>
            <input
              type="radio"
              id={inputId}
              name={grupo}
              className="peer sr-only"
              checked={activo}
              disabled={disabled}
              onChange={() => onChange(criticidad)}
            />
            <label
              htmlFor={inputId}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
                disabled
                  ? 'cursor-not-allowed opacity-55'
                  : 'cursor-pointer peer-disabled:cursor-not-allowed',
                activo
                  ? cn(info.fondoSolido, info.textoSolido)
                  : 'border border-line-input bg-surface text-ink hover:bg-canvas',
              )}
            >
              {!activo && (
                <span className={cn('size-2 shrink-0 rounded-full', info.punto)} aria-hidden="true" />
              )}
              {info.etiqueta}
            </label>
          </div>
        );
      })}
    </div>
  );
}
