import type { ProximoServicioDTO } from '@taller/shared';
import { Link } from 'react-router';
import { EstadoError } from '@/components/estados/EstadoError';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useProximosServicios } from '../api';
import { formatearDia, textoDeFaltante } from '../formato';

function Fila({ servicio }: { servicio: ProximoServicioDTO }) {
  const { vencido, nuncaRegistrado, progreso } = servicio;
  return (
    <li className="py-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 text-[14.5px] font-semibold text-ink">{servicio.nombre}</p>
        {/* Vencido va en tinta oscura: rojo, amarillo y verde son sólo del semáforo del presupuesto. */}
        <p
          className={cn(
            'shrink-0 text-[12.5px]',
            vencido ? 'rounded-full bg-aviso px-2.5 py-0.5 font-semibold text-white' : 'text-ink-2',
          )}
        >
          {nuncaRegistrado
            ? 'Sin registros'
            : vencido
              ? 'Vencido'
              : textoDeFaltante(servicio.faltanKm, servicio.faltanDias)}
        </p>
      </div>
      {!nuncaRegistrado && progreso !== null && (
        <div
          role="progressbar"
          aria-label={`Avance del intervalo de ${servicio.nombre}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progreso * 100)}
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-segmentado"
        >
          <div
            className={cn('h-full rounded-full', vencido ? 'bg-aviso' : 'bg-brand')}
            style={{ width: `${Math.round(progreso * 100)}%` }}
          />
        </div>
      )}
      {vencido && servicio.proximoKm !== null && servicio.faltanKm !== null && servicio.faltanKm < 0 && (
        <p className="mt-1 text-[12px] text-ink-2">
          Pasó por {Math.abs(servicio.faltanKm).toLocaleString('es-AR')} km.
        </p>
      )}
      {vencido && servicio.proximaFecha && servicio.faltanDias !== null && servicio.faltanDias <= 0 && (
        <p className="mt-1 text-[12px] text-ink-2">Correspondía el {formatearDia(servicio.proximaFecha)}.</p>
      )}
      {!servicio.exacto && !nuncaRegistrado && (
        <p className="mt-1 text-[12px] text-ink-2">
          Aproximado: se calculó por subsistema y texto, sin una pieza vinculada.
        </p>
      )}
    </li>
  );
}

/**
 * Tarjeta "Próximos servicios" (app/historial.png): vencidos primero, con barra de avance, y la aclaración cuando el
 * match es aproximado. Sólo muestra lo que tiene un intervalo cargado (H-5): no estima a ojo.
 */
export function TarjetaProximosServicios({
  vehiculoId,
  puedeCargarIntervalos,
}: {
  vehiculoId: number;
  puedeCargarIntervalos: boolean;
}) {
  const proximos = useProximosServicios(vehiculoId);

  return (
    <section
      aria-label="Próximos servicios"
      className="rounded-card border border-line bg-surface p-5 shadow-card"
    >
      <h2 className="font-display text-[17px] font-semibold text-ink">Próximos servicios</h2>

      {proximos.isPending && (
        <div
          role="status"
          aria-busy="true"
          aria-label="Cargando los próximos servicios"
          className="mt-3 space-y-3"
        >
          <Skeleton className="h-4 w-2/3 rounded-full" />
          <Skeleton className="h-2 w-full rounded-full" />
          <Skeleton className="h-4 w-1/2 rounded-full" />
          <Skeleton className="h-2 w-full rounded-full" />
        </div>
      )}

      {proximos.isError && (
        <EstadoError
          titulo="No pudimos calcular los próximos servicios"
          texto="La cronología sigue disponible. Reintentá en unos segundos."
          code={proximos.error instanceof ErrorApi ? proximos.error.code : 'ERROR_INESPERADO'}
          requestId={proximos.error instanceof ErrorApi ? proximos.error.requestId : null}
          onReintentar={() => proximos.refetch()}
        />
      )}

      {proximos.isSuccess && (
        <>
          {proximos.data.servicios.length === 0 ? (
            <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">
              Todavía no hay intervalos de mantenimiento cargados, así que no hay sugerencias.
              {puedeCargarIntervalos && (
                <>
                  {' '}
                  <Link
                    to="/admin/catalogo/intervalos"
                    className="font-medium text-brand-ink hover:underline"
                  >
                    Cargar intervalos
                  </Link>
                </>
              )}
            </p>
          ) : (
            <ul className="mt-1 divide-y divide-line-soft">
              {proximos.data.servicios.map((servicio) => (
                <Fila key={servicio.intervaloId} servicio={servicio} />
              ))}
            </ul>
          )}
          <p className="mt-3 text-[12px] leading-snug text-ink-2">
            Se calcula con los intervalos cargados por el taller. Sin intervalo cargado, no hay sugerencia.
          </p>
        </>
      )}
    </section>
  );
}
