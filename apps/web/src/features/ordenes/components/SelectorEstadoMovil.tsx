import type { EstadoVisibleOT } from '@taller/shared';
import { ETIQUETA_ESTADO_VISIBLE_OT } from '@/components/EstadoOtBadge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { COLUMNAS_TABLERO } from '../constantes';

interface SelectorEstadoMovilProps {
  estado: EstadoVisibleOT;
  onCambiar: (estado: EstadoVisibleOT) => void;
  conteos: Record<EstadoVisibleOT, number>;
  soloMias: boolean;
  onCambiarSoloMias: (valor: boolean) => void;
  puedeFiltrarPorMi: boolean;
  total: number;
}

/** Selector por chips del tablero móvil (movil/m-tablero.png). */
export function SelectorEstadoMovil({
  estado,
  onCambiar,
  conteos,
  soloMias,
  onCambiarSoloMias,
  puedeFiltrarPorMi,
  total,
}: SelectorEstadoMovilProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {COLUMNAS_TABLERO.map((columna) => {
          const activo = columna === estado;
          return (
            <button
              key={columna}
              type="button"
              onClick={() => onCambiar(columna)}
              className={cn(
                'flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold whitespace-nowrap',
                activo ? 'bg-ink text-white' : 'bg-surface text-ink-2 shadow-card',
              )}
            >
              {ETIQUETA_ESTADO_VISIBLE_OT[columna]}
              <span
                className={cn(
                  'grid size-5 place-items-center rounded-full text-[11px] font-bold',
                  activo ? 'bg-surface text-ink' : 'bg-hover-fantasma text-ink-2',
                )}
              >
                {conteos[columna]}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3">
        {puedeFiltrarPorMi ? (
          <div className="flex items-center gap-2.5 text-[13.5px] text-ink">
            <Switch id="solo-mis-ordenes" checked={soloMias} onCheckedChange={onCambiarSoloMias} />
            <Label htmlFor="solo-mis-ordenes">Sólo mis órdenes</Label>
          </div>
        ) : (
          <span />
        )}
        <p className="text-[12.5px] text-ink-2">
          {total} {total === 1 ? 'orden en total' : 'órdenes en total'}
        </p>
      </div>
    </div>
  );
}
