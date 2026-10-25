import type { RenglonPresupuestoDTO } from '@taller/shared';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Money } from '@/components/Money';
import { CRITICIDAD_INFO, Semaforo } from '@/components/Semaforo';
import { Button } from '@/components/ui/button';
import { useSubsistemas } from '@/features/agenda/api';
import { mensajeDeError } from '@/lib/formularios';
import { cn } from '@/lib/utils';
import { useEditarRenglon, useEliminarRenglon } from '../api';
import { calcularSubtotalRenglon } from '../calculos';
import { AgregarItem } from './AgregarItem';
import { ItemRenglon } from './ItemRenglon';
import { SelectorCriticidad } from './SelectorCriticidad';

interface RenglonCardProps {
  presupuestoId: number;
  renglon: RenglonPresupuestoDTO;
  /** Sólo se puede editar mientras el presupuesto esté BORRADOR (PR-1). */
  editable: boolean;
}

/** Un renglón expandible del editor (app/presupuesto-borrador.png): criticidad, ítems y su subtotal. */
export function RenglonCard({ presupuestoId, renglon, editable }: RenglonCardProps) {
  const subsistemas = useSubsistemas();
  const editarRenglon = useEditarRenglon(presupuestoId);
  const eliminarRenglon = useEliminarRenglon(presupuestoId);
  const info = CRITICIDAD_INFO[renglon.criticidad];
  const subsistema = subsistemas.data?.find((s) => s.id === renglon.subsistemaId);

  return (
    <div className="overflow-hidden rounded-card border border-line">
      <div className={cn('px-5 py-4', info.fondoSuave)}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Semaforo criticidad={renglon.criticidad} />
              <span className={cn('text-[12.5px]', info.textoSuave)}>{info.explicacion}</span>
            </div>
            <h4 className="mt-1 font-display text-[15px] font-semibold text-ink">{renglon.descripcion}</h4>
            {subsistema && <p className="text-[12.5px] text-ink-2">{subsistema.nombre}</p>}
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Money value={calcularSubtotalRenglon(renglon)} className="text-[15px] font-semibold text-ink" />
            {editable && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Quitar el renglón ${renglon.descripcion}`}
                disabled={eliminarRenglon.isPending}
                onClick={() =>
                  eliminarRenglon.mutate(renglon.id, {
                    onError: (error) => toast.error(mensajeDeError(error)),
                  })
                }
              >
                <X className="size-4" aria-hidden="true" />
              </Button>
            )}
          </div>
        </div>
        {editable && (
          <div className="mt-3">
            <SelectorCriticidad
              value={renglon.criticidad}
              disabled={editarRenglon.isPending}
              onChange={(criticidad) =>
                editarRenglon.mutate(
                  { renglonId: renglon.id, datos: { criticidad } },
                  { onError: (error) => toast.error(mensajeDeError(error)) },
                )
              }
            />
          </div>
        )}
      </div>

      {renglon.items.length > 0 && (
        <div className="divide-y divide-line-soft px-5">
          {renglon.items.map((item) => (
            <ItemRenglon
              key={item.id}
              presupuestoId={presupuestoId}
              renglonId={renglon.id}
              item={item}
              editable={editable}
            />
          ))}
        </div>
      )}

      {editable && (
        <div className="border-t border-line-soft px-5 py-3.5">
          <AgregarItem presupuestoId={presupuestoId} renglonId={renglon.id} />
        </div>
      )}
    </div>
  );
}
