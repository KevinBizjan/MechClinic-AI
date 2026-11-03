import type { ItemHistorialDTO } from '@taller/shared';
import { Car, Download, History, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';
import { useDescargarHistorialPdf, useHistorialVehiculo } from '../api';
import { formatearKm } from '../formato';
import { DialogoNotaCorreccion } from './DialogoNotaCorreccion';
import { TarjetaProximosServicios } from './TarjetaProximosServicios';
import { TarjetaServicio } from './TarjetaServicio';

export interface VehiculoElegible {
  id: number;
  patente: string;
}

interface HistorialDeVehiculoProps {
  vehiculoId: number;
  /** Los vehículos del cliente, para pasar de uno a otro sin volver a la lista (app/historial.png). */
  selector?: { vehiculos: VehiculoElegible[]; onElegir: (id: number) => void };
}

/** Esqueleto de estados/historial-cargando.png: la cabecera, la cronología y dos tarjetas a la derecha. */
function CargandoHistorial() {
  return (
    <EstadoCargando etiqueta="Cargando el historial">
      <Skeleton className="h-[78px] rounded-panel" />
      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_372px]">
        <Skeleton className="h-[320px] rounded-panel lg:h-[694px]" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-[210px] rounded-panel" />
          <Skeleton className="hidden h-[470px] rounded-panel lg:block" />
        </div>
      </div>
    </EstadoCargando>
  );
}

function SelectorDePatente({
  vehiculos,
  actual,
  onElegir,
}: {
  vehiculos: VehiculoElegible[];
  actual: number;
  onElegir: (id: number) => void;
}) {
  return (
    <fieldset className="flex gap-1 rounded-control bg-lateral-tarjeta p-1">
      <legend className="sr-only">Elegir vehículo</legend>
      {vehiculos.map((vehiculo) => (
        <button
          key={vehiculo.id}
          type="button"
          aria-pressed={vehiculo.id === actual}
          onClick={() => onElegir(vehiculo.id)}
          className={cn(
            'min-h-9 rounded-compacto px-3 font-mono text-[12px] font-semibold tracking-[.06em] transition-colors',
            vehiculo.id === actual ? 'bg-brand text-white' : 'text-lateral-texto hover:bg-lateral-hover',
          )}
        >
          {vehiculo.patente}
        </button>
      ))}
    </fieldset>
  );
}

/**
 * Historial clínico de un vehículo (M6-P6): cabecera, cronología por servicio y próximos servicios. Sirve a las rutas
 * del taller y del cliente; qué ve cada uno (por ejemplo el responsable de las órdenes anteriores) lo decide la API.
 */
export function HistorialDeVehiculo({ vehiculoId, selector }: HistorialDeVehiculoProps) {
  const yo = useUsuarioActual();
  const esCliente = yo.rol === 'CLIENTE';
  const esMovil = useMediaQuery(CONSULTA_MOVIL);
  const historial = useHistorialVehiculo(vehiculoId);
  const descargarPdf = useDescargarHistorialPdf();
  // Qué servicios están abiertos: el primero en escritorio (app/historial.png) y todos en el celular (m-historial.png).
  const [abiertos, setAbiertos] = useState<{ vehiculoId: number; ids: Set<number> } | null>(null);
  const [nota, setNota] = useState<{ otId: number; item: ItemHistorialDTO } | null>(null);

  if (historial.isPending) return <CargandoHistorial />;
  if (historial.isError) {
    const error = historial.error;
    return (
      <EstadoError
        titulo="No pudimos cargar el historial"
        texto="La cronología del vehículo no llegó. Los servicios registrados no se modificaron."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => historial.refetch()}
      />
    );
  }

  const { vehiculo, titular, kmActual, servicios } = historial.data;
  if (servicios.length === 0) {
    return (
      <EstadoVacio
        icono={History}
        titulo="Este vehículo aún no tiene servicios"
        texto="El historial clínico se completa cuando se entrega la primera orden de trabajo."
        acciones={
          esCliente ? (
            <Button asChild>
              <Link to="/cliente/turnos/nuevo">Pedir un turno</Link>
            </Button>
          ) : (
            <Button asChild>
              <Link to="/taller/ordenes">Ver órdenes de trabajo</Link>
            </Button>
          )
        }
      />
    );
  }

  // El estado de apertura es por vehículo: al cambiar de patente se vuelve al valor inicial.
  const ids =
    abiertos?.vehiculoId === vehiculoId
      ? abiertos.ids
      : new Set(esMovil ? servicios.map((s) => s.otId) : [servicios[0]?.otId ?? 0]);
  const alternar = (otId: number) => {
    const nuevos = new Set(ids);
    if (nuevos.has(otId)) nuevos.delete(otId);
    else nuevos.add(otId);
    setAbiertos({ vehiculoId, ids: nuevos });
  };

  const alDescargar = () =>
    descargarPdf.mutate(
      { vehiculoId, patente: vehiculo.patente },
      { onError: (error) => toast.error(mensajeDeError(error)) },
    );
  const botonPdf = (
    <Button type="button" onClick={alDescargar} disabled={descargarPdf.isPending}>
      {descargarPdf.isPending ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <Download aria-hidden="true" />
      )}
      Exportar PDF
    </Button>
  );

  const detalle = [
    titular && !esCliente ? `Titular: ${titular.nombre} ${titular.apellido ?? ''}`.trim() : null,
    kmActual !== null ? formatearKm(kmActual) : null,
    `${servicios.length} ${servicios.length === 1 ? 'servicio registrado' : 'servicios registrados'}`,
  ]
    .filter((parte) => parte !== null)
    .join(' · ');

  return (
    <div className="flex flex-col gap-4">
      {/* Escritorio: tarjeta oscura (app/historial.png). Celular: título, patente y descarga (m-historial.png). */}
      {!esMovil && (
        <header className="flex items-center justify-between gap-4 rounded-panel bg-lateral px-5 py-4 text-white shadow-elevada">
          <div className="flex min-w-0 items-center gap-3.5">
            <span
              className="grid size-11 shrink-0 place-items-center rounded-control bg-lateral-tarjeta text-lateral-icono"
              aria-hidden="true"
            >
              <Car className="size-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-[19px] font-semibold">
                  {vehiculo.marca} {vehiculo.modelo} {vehiculo.anio}
                </h1>
                <PatenteBadge patente={vehiculo.patente} />
              </div>
              <p className="mt-0.5 text-[13px] text-lateral-texto">{detalle}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {selector && selector.vehiculos.length > 1 && (
              <SelectorDePatente
                vehiculos={selector.vehiculos}
                actual={vehiculoId}
                onElegir={selector.onElegir}
              />
            )}
            {botonPdf}
          </div>
        </header>
      )}

      {esMovil && (
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-[20px] font-semibold text-ink">
              {vehiculo.modelo} {vehiculo.anio}
            </h1>
            <div className="mt-1.5 flex items-center gap-2">
              <PatenteBadge patente={vehiculo.patente} />
              {kmActual !== null && <span className="text-[13px] text-ink-2">{formatearKm(kmActual)}</span>}
            </div>
            {selector && selector.vehiculos.length > 1 && (
              <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Elegir vehículo">
                {selector.vehiculos
                  .filter((otro) => otro.id !== vehiculoId)
                  .map((otro) => (
                    <li key={otro.id}>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => selector.onElegir(otro.id)}
                      >
                        Ver {otro.patente}
                      </Button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Exportar PDF"
            className="size-12 shrink-0 rounded-control"
            onClick={alDescargar}
            disabled={descargarPdf.isPending}
          >
            {descargarPdf.isPending ? (
              <Loader2 className="animate-spin" aria-hidden="true" />
            ) : (
              <Download aria-hidden="true" />
            )}
          </Button>
        </header>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_372px] lg:items-start">
        <section
          aria-label="Cronología de servicios"
          className="order-2 flex flex-col gap-3 lg:order-1 lg:rounded-panel lg:border lg:border-line lg:bg-surface lg:p-3 lg:shadow-card"
        >
          <h2 className="px-1 text-[12px] font-bold tracking-[.08em] text-ink-2 uppercase lg:px-3 lg:pt-2 lg:font-display lg:text-[17px] lg:font-semibold lg:tracking-normal lg:text-ink lg:normal-case">
            Cronología de servicios
          </h2>
          {servicios.map((servicio) => (
            <TarjetaServicio
              key={servicio.otId}
              servicio={servicio}
              expandida={ids.has(servicio.otId)}
              onAlternar={() => alternar(servicio.otId)}
              esCliente={esCliente}
              onAgregarNota={
                yo.rol === 'ADMIN' ? (item) => setNota({ otId: servicio.otId, item }) : undefined
              }
              onActualizar={() => historial.refetch()}
            />
          ))}
        </section>

        <div className="order-1 flex flex-col gap-4 lg:order-2">
          <TarjetaProximosServicios vehiculoId={vehiculoId} puedeCargarIntervalos={yo.rol === 'ADMIN'} />
        </div>
      </div>

      <DialogoNotaCorreccion destino={nota} onCerrar={() => setNota(null)} />
    </div>
  );
}
