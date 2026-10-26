import type { OrdenTrabajoDTO } from '@taller/shared';
import { Wrench } from 'lucide-react';
import { AiChip } from '@/components/AiChip';
import { PatenteBadge } from '@/components/PatenteBadge';
import { formatearTiempoRelativo } from '@/lib/fechas';
import { cn } from '@/lib/utils';

interface TarjetaOrdenProps {
  orden: OrdenTrabajoDTO;
  conTriajeIA: boolean;
  ahora: Date;
  onAbrir: (id: number) => void;
}

/** Tarjeta de una OT en el tablero (app/ordenes-tablero.png): abre el modal de detalle al tocarla. */
export function TarjetaOrden({ orden, conTriajeIA, ahora, onAbrir }: TarjetaOrdenProps) {
  const resumen = orden.diagnostico ?? orden.motivoIngreso;

  return (
    <button
      type="button"
      onClick={() => onAbrir(orden.id)}
      className="flex w-full flex-col gap-2 rounded-card border border-line bg-surface p-4 text-left shadow-card transition-[transform,box-shadow] duration-150 hover:-translate-y-0.5 hover:shadow-elevada"
    >
      <div className="flex items-center justify-between gap-2">
        <PatenteBadge patente={orden.vehiculo.patente} />
        {conTriajeIA && <AiChip etiqueta="Triaje" />}
      </div>
      <p className="font-display text-[15px] font-semibold text-ink">
        {orden.vehiculo.marca} {orden.vehiculo.modelo}
      </p>
      <p className="truncate text-[13px] text-ink-2">{resumen}</p>
      <div className="mt-1 flex items-center justify-between gap-2">
        <span className="text-[12px] text-ink-2">{formatearTiempoRelativo(orden.ingresadoEn, ahora)}</span>
        <span
          className={cn(
            'grid size-7 shrink-0 place-items-center rounded-full',
            orden.mecanicoId !== null
              ? 'bg-hover-fantasma text-ink-2'
              : 'border border-dashed border-line-input',
          )}
          title={orden.mecanicoId !== null ? 'Tiene mecánico asignado' : 'Sin mecánico asignado'}
        >
          {orden.mecanicoId !== null && <Wrench className="size-3.5" aria-hidden="true" />}
        </span>
      </div>
    </button>
  );
}
