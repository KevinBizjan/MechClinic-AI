import type { EstadoVisibleOT, OrdenTrabajoDTO } from '@taller/shared';
import { ETIQUETA_ESTADO_VISIBLE_OT, PuntoEstadoOt } from '@/components/EstadoOtBadge';
import { TarjetaOrden } from './TarjetaOrden';

interface ColumnaOrdenesProps {
  estado: EstadoVisibleOT;
  ordenes: OrdenTrabajoDTO[];
  conTriaje: Set<number>;
  ahora: Date;
  onAbrir: (id: number) => void;
}

/** Una columna del tablero (app/ordenes-tablero.png): cabecera con el punto del estado y el conteo. */
export function ColumnaOrdenes({ estado, ordenes, conTriaje, ahora, onAbrir }: ColumnaOrdenesProps) {
  return (
    <div className="flex min-w-[260px] flex-1 flex-col gap-3 rounded-card bg-column p-3">
      <div className="flex items-center gap-2 px-1">
        <PuntoEstadoOt estado={estado} />
        <h3 className="flex-1 truncate text-[14px] font-semibold text-ink">
          {ETIQUETA_ESTADO_VISIBLE_OT[estado]}
        </h3>
        <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[12px] font-semibold text-ink">
          {ordenes.length}
        </span>
      </div>
      <div className="flex flex-col gap-2.5 overflow-y-auto">
        {ordenes.length === 0 ? (
          <div className="rounded-card border-[1.5px] border-dashed border-line-input p-4 text-center text-[13px] text-ink-2">
            Ninguna orden coincide con el filtro
          </div>
        ) : (
          ordenes.map((orden) => (
            <TarjetaOrden
              key={orden.id}
              orden={orden}
              conTriajeIA={conTriaje.has(orden.id)}
              ahora={ahora}
              onAbrir={onAbrir}
            />
          ))
        )}
      </div>
    </div>
  );
}
