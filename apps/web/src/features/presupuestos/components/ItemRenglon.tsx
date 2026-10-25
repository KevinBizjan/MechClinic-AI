import type { ItemPresupuestoDTO } from '@taller/shared';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Money } from '@/components/Money';
import { Button } from '@/components/ui/button';
import { mensajeDeError } from '@/lib/formularios';
import { useEliminarItem } from '../api';

const formatearCantidad = (item: ItemPresupuestoDTO) => {
  const numero = Number(item.cantidad).toLocaleString('es-AR', { maximumFractionDigits: 2 });
  return item.tipo === 'MANO_OBRA' ? `${numero} h` : numero;
};

interface ItemRenglonProps {
  presupuestoId: number;
  renglonId: number;
  item: ItemPresupuestoDTO;
  editable: boolean;
}

/** Una fila de ítem del editor (app/presupuesto-borrador.png): cantidad, precio unitario y subtotal. */
export function ItemRenglon({ presupuestoId, renglonId, item, editable }: ItemRenglonProps) {
  const eliminar = useEliminarItem(presupuestoId);

  return (
    <div className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-medium text-ink">{item.descripcion}</p>
        <p className="text-[12.5px] text-ink-2">
          {item.tipo === 'REPUESTO' ? 'Repuesto' : 'Mano de obra · horas'}
        </p>
      </div>
      <span className="w-14 shrink-0 text-center font-mono text-[13px] text-ink-2">
        {formatearCantidad(item)}
      </span>
      <Money value={item.precioUnitario} className="w-24 shrink-0 text-right text-[13px] text-ink-2" />
      <Money value={item.subtotal} className="w-24 shrink-0 text-right text-[14px] font-semibold text-ink" />
      {editable && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Quitar ${item.descripcion}`}
          disabled={eliminar.isPending}
          onClick={() =>
            eliminar.mutate(
              { renglonId, itemId: item.id },
              { onError: (error) => toast.error(mensajeDeError(error)) },
            )
          }
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
