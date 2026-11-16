import type { EstadoVisibleOT, OrdenTrabajoDTO } from '@taller/shared';
import { ClipboardList, Plus } from 'lucide-react';
import { useState } from 'react';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { useAhora } from '@/lib/use-ahora';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { useTableroDeOrdenes, useTriajeDeOrdenes } from '../api';
import { ColumnaOrdenes } from '../components/ColumnaOrdenes';
import { DialogoRecepcion } from '../components/DialogoRecepcion';
import { FiltrosOrdenes, type FiltroTablero } from '../components/FiltrosOrdenes';
import { ModalDetalleOt } from '../components/ModalDetalleOt';
import { SelectorEstadoMovil } from '../components/SelectorEstadoMovil';
import { TarjetaOrden } from '../components/TarjetaOrden';
import { COLUMNAS_TABLERO } from '../constantes';

/** Esqueleto de estados/ordenes-cargando.png: la barra de filtros y las columnas del tablero. */
function CargandoTablero() {
  return (
    <div role="status" aria-busy="true" aria-label="Cargando el tablero" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <Skeleton className="h-10 w-[280px]" />
        <Skeleton className="h-10 w-[200px]" />
      </div>
      <div className="flex gap-3">
        {COLUMNAS_TABLERO.map((columna) => (
          <Skeleton key={columna} className="h-[360px] flex-1" />
        ))}
      </div>
    </div>
  );
}

function agruparPorColumna(ordenes: OrdenTrabajoDTO[]): Map<EstadoVisibleOT, OrdenTrabajoDTO[]> {
  return new Map(
    COLUMNAS_TABLERO.map((columna) => [columna, ordenes.filter((ot) => ot.estadoVisible === columna)]),
  );
}

/**
 * /taller/ordenes (M5-P6, docs/requisitos/02 §2/§3): tablero por estado visible, con los filtros de arriba, el
 * selector de chips en móvil, la recepción de vehículo y el modal de detalle de cada OT.
 */
export function PaginaOrdenes() {
  const yo = useUsuarioActual();
  const puedeRecepcionar = yo.rol === 'ADMIN';
  const puedeFiltrarPorMi = yo.rol === 'MECANICO';
  const movil = useMediaQuery(CONSULTA_MOVIL);
  const ahora = useAhora();

  const [filtro, setFiltro] = useState<FiltroTablero>('TODAS');
  const [soloMias, setSoloMias] = useState(false);
  const [estadoMovil, setEstadoMovil] = useState<EstadoVisibleOT>('BORRADOR');
  const [recepcionAbierta, setRecepcionAbierta] = useState(false);
  const [otAbiertaId, setOtAbiertaId] = useState<number | null>(null);

  const filtraPorMi = movil ? soloMias : filtro === 'MIS_ORDENES';
  // Se trae todo y se filtra acá: la recepción no asigna mecánico, así que "mis órdenes" incluye las sin asignar.
  const tablero = useTableroDeOrdenes(null);
  const conTriaje = useTriajeDeOrdenes(tablero.data ?? []);

  const dialogos = (
    <>
      <DialogoRecepcion abierto={recepcionAbierta} onCerrar={() => setRecepcionAbierta(false)} />
      <ModalDetalleOt otId={otAbiertaId} onCerrar={() => setOtAbiertaId(null)} />
    </>
  );

  if (tablero.isPending) return <CargandoTablero />;

  if (tablero.isError) {
    const error = tablero.error;
    return (
      <EstadoError
        titulo="No pudimos cargar el tablero"
        texto="No se pudieron traer las órdenes de trabajo. Ninguna orden cambió de estado."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => tablero.refetch()}
      />
    );
  }

  const ordenes = filtraPorMi
    ? tablero.data.filter((ot) => ot.mecanicoId === null || ot.mecanicoId === yo.empleadoId)
    : tablero.data;
  const sinFiltros = filtro === 'TODAS' && !soloMias;

  if (ordenes.length === 0 && sinFiltros) {
    return (
      <>
        <EstadoVacio
          icono={ClipboardList}
          titulo="No hay órdenes abiertas"
          texto="El tablero se llena cuando se recepciona un vehículo en mostrador."
          acciones={
            puedeRecepcionar && (
              <Button onClick={() => setRecepcionAbierta(true)}>Recepción de vehículo</Button>
            )
          }
        />
        {dialogos}
      </>
    );
  }

  const filtradas = filtro === 'CON_TRIAJE' ? ordenes.filter((ot) => conTriaje.has(ot.id)) : ordenes;
  const porColumna = agruparPorColumna(filtradas);
  const conteos = Object.fromEntries(
    COLUMNAS_TABLERO.map((columna) => [columna, porColumna.get(columna)?.length ?? 0]),
  ) as Record<EstadoVisibleOT, number>;

  return (
    <div>
      <div className="mb-4">
        {movil ? (
          <SelectorEstadoMovil
            estado={estadoMovil}
            onCambiar={setEstadoMovil}
            conteos={conteos}
            soloMias={soloMias}
            onCambiarSoloMias={setSoloMias}
            puedeFiltrarPorMi={puedeFiltrarPorMi}
            total={ordenes.length}
          />
        ) : (
          <div className="flex items-center justify-between gap-3">
            <FiltrosOrdenes valor={filtro} onCambiar={setFiltro} puedeFiltrarPorMi={puedeFiltrarPorMi} />
            {puedeRecepcionar && (
              <Button onClick={() => setRecepcionAbierta(true)}>
                <Plus aria-hidden="true" />
                Recepción de vehículo
              </Button>
            )}
          </div>
        )}
      </div>

      {movil ? (
        <div className="flex flex-col gap-2.5">
          {(porColumna.get(estadoMovil) ?? []).length === 0 ? (
            <div className="rounded-card border-[1.5px] border-dashed border-line-input p-4 text-center text-[13px] text-ink-2">
              Ninguna orden coincide con el filtro
            </div>
          ) : (
            porColumna
              .get(estadoMovil)
              ?.map((orden) => (
                <TarjetaOrden
                  key={orden.id}
                  orden={orden}
                  conTriajeIA={conTriaje.has(orden.id)}
                  ahora={ahora}
                  onAbrir={setOtAbiertaId}
                />
              ))
          )}
        </div>
      ) : (
        <div className="flex gap-3 overflow-x-auto">
          {COLUMNAS_TABLERO.map((columna) => (
            <ColumnaOrdenes
              key={columna}
              estado={columna}
              ordenes={porColumna.get(columna) ?? []}
              conTriaje={conTriaje}
              ahora={ahora}
              onAbrir={setOtAbiertaId}
            />
          ))}
        </div>
      )}

      {dialogos}
    </div>
  );
}
