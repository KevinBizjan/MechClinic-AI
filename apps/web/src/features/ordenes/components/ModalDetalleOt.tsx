import type { EstadoOT, OrdenTrabajoDetalleDTO, OtHistorialEstadoDTO } from '@taller/shared';
import { Camera, Car, ClipboardList, Download, Hourglass, Loader2, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { AiChip } from '@/components/AiChip';
import { EstadoOtBadge } from '@/components/EstadoOtBadge';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTurno } from '@/features/agenda/api';
import { nombreCompleto } from '@/features/clientes/components/DialogoCliente';
import { formatearDiaCorto, partesEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import {
  useCrearPresupuesto,
  useDescargarOtPdf,
  useEntregarOt,
  useFinalizarOt,
  useItemsDeOt,
  useOrdenTrabajo,
  useReanudarOt,
} from '../api';
import { DialogoCancelarOt } from './DialogoCancelarOt';
import { DialogoPausarEsperaRepuestos } from './DialogoPausarEsperaRepuestos';
import { EstadoDelMotor } from './EstadoDelMotor';
import { FotosDelItem } from './FotosDelItem';

interface ModalDetalleOtProps {
  /** `null` con el modal cerrado. */
  otId: number | null;
  onCerrar: () => void;
}

/**
 * Modal de detalle de una OT (M5-P6, app/ordenes-detalle-*.png): tres pestañas (Resumen mecánico, Triaje IA,
 * Consumos) y los comandos según el estado visible y el rol del actor (OT-1 a OT-5).
 */
export function ModalDetalleOt({ otId, onCerrar }: ModalDetalleOtProps) {
  return (
    <Dialog open={otId !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent
        showCloseButton={false}
        className="flex h-[min(724px,calc(100dvh-2rem))] max-w-[1000px] flex-col gap-0 overflow-hidden rounded-modal p-0 shadow-modal"
      >
        {otId !== null && <ContenidoDetalleOt key={otId} otId={otId} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function ContenidoDetalleOt({ otId, onCerrar }: { otId: number; onCerrar: () => void }) {
  const consulta = useOrdenTrabajo(otId);
  const yo = useUsuarioActual();
  const navigate = useNavigate();
  const [pausando, setPausando] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  const reanudar = useReanudarOt();
  const finalizar = useFinalizarOt();
  const entregar = useEntregarOt();
  const descargarPdf = useDescargarOtPdf();
  const crearPresupuesto = useCrearPresupuesto();

  if (consulta.isPending) {
    return (
      <div
        className="flex flex-1 flex-col gap-4 p-6"
        role="status"
        aria-busy="true"
        aria-label="Cargando la orden"
      >
        <Skeleton className="h-10 w-2/3" />
        <div className="flex flex-1 gap-4">
          <Skeleton className="h-full w-[260px]" />
          <Skeleton className="h-full flex-1" />
        </div>
      </div>
    );
  }

  if (consulta.isError || !consulta.data) {
    const error = consulta.error;
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <EstadoError
          titulo="No pudimos cargar la orden"
          code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
          requestId={error instanceof ErrorApi ? error.requestId : null}
          onReintentar={() => consulta.refetch()}
        />
      </div>
    );
  }

  const ot = consulta.data;
  const ingreso = partesEnElTaller(ot.ingresadoEn);
  const esAdmin = yo.rol === 'ADMIN';
  const esMecanico = yo.rol === 'MECANICO';
  const enPresupuesto = ot.estadoVisible === 'BORRADOR' || ot.estadoVisible === 'PRESUPUESTADO';
  const puedeCancelar = esAdmin && enPresupuesto;
  const tienePresupuestoVigente = ot.presupuestoVigenteId !== null;
  // Ver un presupuesto en curso es de ADMIN y MECANICO; crear uno (POST .../presupuestos) es sólo de MECANICO
  // (docs/requisitos/02 §3), y sólo si la OT está en un estado que todavía admite presupuestar (PENDIENTE o
  // EN_REPARACION: ahí entra un presupuesto adicional, OT-2).
  const puedeAbrirPresupuesto = tienePresupuestoVigente
    ? esAdmin || esMecanico
    : esMecanico && (ot.estado === 'PENDIENTE' || ot.estado === 'EN_REPARACION');

  const alAbrirPresupuesto = () => {
    if (ot.presupuestoVigenteId !== null) {
      navigate(`/taller/presupuestos/${ot.presupuestoVigenteId}`);
      return;
    }
    crearPresupuesto.mutate(ot.id, {
      onSuccess: (presupuesto) => navigate(`/taller/presupuestos/${presupuesto.id}`),
      onError: (error) => toast.error(mensajeDeError(error)),
    });
  };

  const alReanudar = () =>
    reanudar.mutate(ot.id, {
      onSuccess: () => toast.success('Reparación reanudada.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });
  const alFinalizar = () =>
    finalizar.mutate(ot.id, {
      onSuccess: () => toast.success('Orden finalizada.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });
  const alDescargarPdf = () =>
    descargarPdf.mutate(ot.id, {
      onError: (error) => toast.error(mensajeDeError(error)),
    });
  const alEntregar = () =>
    entregar.mutate(ot.id, {
      onSuccess: () => toast.success('Vehículo entregado.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });

  return (
    <>
      <div className="flex items-start justify-between gap-3 border-b border-line px-6 py-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-display text-xl font-semibold text-ink">
              OT-{String(ot.id).padStart(6, '0')}
            </h2>
            <EstadoOtBadge estado={ot.estadoVisible} />
          </div>
          <p className="mt-1 truncate text-[13px] text-ink-2">
            Recepcionada el {formatearDiaCorto(ingreso.dia)} {ingreso.hora} · {ot.motivoIngreso}
          </p>
        </div>
        <Button type="button" variant="ghost" size="icon" aria-label="Cerrar el detalle" onClick={onCerrar}>
          <X className="size-5" aria-hidden="true" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <PanelVehiculo ot={ot} />

        <div className="min-w-0 flex-1 overflow-y-auto px-6 py-5">
          <Tabs defaultValue="resumen">
            <TabsList>
              <TabsTrigger value="resumen">Resumen mecánico</TabsTrigger>
              <TabsTrigger value="triaje">Triaje IA</TabsTrigger>
              <TabsTrigger value="consumos">Consumos</TabsTrigger>
            </TabsList>
            <TabsContent value="resumen">
              <PestanaResumen ot={ot} />
            </TabsContent>
            <TabsContent value="triaje">
              <PestanaTriajeIA turnoId={ot.turnoId} />
            </TabsContent>
            <TabsContent value="consumos">
              <PestanaConsumos ot={ot} />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-6 py-4">
        <Button type="button" variant="outline" disabled={descargarPdf.isPending} onClick={alDescargarPdf}>
          {descargarPdf.isPending ? (
            <Loader2 className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-4" aria-hidden="true" />
          )}
          PDF de la orden
        </Button>
        <div className="flex flex-wrap justify-end gap-2.5">
          {puedeCancelar && (
            <Button type="button" variant="outline" onClick={() => setCancelando(true)}>
              Cancelar orden
            </Button>
          )}
          {puedeAbrirPresupuesto && (
            <Button type="button" disabled={crearPresupuesto.isPending} onClick={alAbrirPresupuesto}>
              {crearPresupuesto.isPending && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
              {tienePresupuestoVigente ? 'Ver presupuesto' : 'Crear presupuesto'}
            </Button>
          )}
          {esMecanico && ot.estadoVisible === 'EN_REPARACION' && (
            <>
              <Button type="button" variant="outline" onClick={() => setPausando(true)}>
                Pasar a espera de repuestos
              </Button>
              <Button type="button" disabled={finalizar.isPending} onClick={alFinalizar}>
                Finalizar orden
              </Button>
            </>
          )}
          {esMecanico && ot.estadoVisible === 'ESPERA_REPUESTOS' && (
            <Button type="button" disabled={reanudar.isPending} onClick={alReanudar}>
              Reanudar reparación
            </Button>
          )}
          {esAdmin && ot.estadoVisible === 'FINALIZADO' && (
            <Button type="button" disabled={entregar.isPending} onClick={alEntregar}>
              Entregar vehículo
            </Button>
          )}
        </div>
      </div>

      <DialogoPausarEsperaRepuestos otId={pausando ? ot.id : null} onCerrar={() => setPausando(false)} />
      <DialogoCancelarOt otId={cancelando ? ot.id : null} onCerrar={() => setCancelando(false)} />
    </>
  );
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2 text-[13px]">
      <dt className="text-ink-2">{etiqueta}</dt>
      <dd className="truncate font-semibold text-ink">{valor}</dd>
    </div>
  );
}

function PanelVehiculo({ ot }: { ot: OrdenTrabajoDetalleDTO }) {
  return (
    <div className="flex w-[260px] shrink-0 flex-col gap-4 overflow-y-auto border-r border-line p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-control bg-ink text-white">
          <Car className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-[15px] font-semibold text-ink">
            {ot.vehiculo.marca} {ot.vehiculo.modelo}
          </p>
          <PatenteBadge patente={ot.vehiculo.patente} className="mt-1" />
        </div>
      </div>

      <dl className="flex flex-col divide-y divide-line-soft border-y border-line-soft">
        <Dato etiqueta="Kilometraje" valor={`${new Intl.NumberFormat('es-AR').format(ot.kmIngreso)} km`} />
        <Dato etiqueta="Titular" valor={nombreCompleto(ot.cliente)} />
        <Dato etiqueta="Mecánico" valor={ot.mecanicoId !== null ? `#${ot.mecanicoId}` : 'Sin asignar'} />
      </dl>

      {/* El CLIENTE nunca llega a este modal (ruta /taller/ordenes, OT-7): `estadoMotor` siempre está presente. */}
      <EstadoDelMotor
        otId={ot.id}
        estadoMotor={ot.estadoMotor ?? null}
        editable={ot.estado !== 'ENTREGADO' && ot.estado !== 'CANCELADA'}
      />
    </div>
  );
}

/** Descripción de una transición del historial (sólo con lo que guarda `ot_historial_estados`: sin fabricar). */
function etiquetaTransicion(entrada: OtHistorialEstadoDTO): string {
  if (entrada.estadoAnterior === null) return 'Recepción en mostrador';
  const ETIQUETAS: Record<EstadoOT, string> = {
    PENDIENTE: 'Reabierta',
    EN_REPARACION:
      entrada.estadoAnterior === 'ESPERA_REPUESTOS'
        ? 'Reanudó la reparación'
        : 'Presupuesto aprobado: en reparación',
    ESPERA_REPUESTOS: 'Pasó a espera de repuestos',
    FINALIZADO: 'Finalizada',
    ENTREGADO: 'Entregada',
    CANCELADA: 'Cancelada',
  };
  return ETIQUETAS[entrada.estadoNuevo];
}

function PestanaResumen({ ot }: { ot: OrdenTrabajoDetalleDTO }) {
  const historialDesc = [...ot.historialEstados].reverse();
  return (
    <div className="flex flex-col gap-5">
      {ot.diagnostico && (
        <div>
          <p className="text-[11px] font-semibold tracking-[.07em] text-ink-2 uppercase">
            Diagnóstico del mecánico
          </p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink">{ot.diagnostico}</p>
        </div>
      )}
      <div>
        <p className="text-[11px] font-semibold tracking-[.07em] text-ink-2 uppercase">
          Historial de estados
        </p>
        <ul className="mt-2 flex flex-col gap-3">
          {historialDesc.map((entrada) => (
            <li key={`${entrada.estadoNuevo}-${entrada.creadoEn}`} className="flex items-start gap-2.5">
              <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] text-ink">{etiquetaTransicion(entrada)}</p>
                {entrada.nota && <p className="text-[12.5px] text-ink-2">{entrada.nota}</p>}
              </div>
              <span className="shrink-0 font-mono text-[12px] text-ink-2">
                {formatearDiaCorto(partesEnElTaller(entrada.creadoEn).dia)}{' '}
                {partesEnElTaller(entrada.creadoEn).hora}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function PestanaTriajeIA({ turnoId }: { turnoId: number | null }) {
  const turno = useTurno(turnoId);

  if (turnoId === null) {
    return (
      <EstadoVacio
        icono={Sparkles}
        titulo="Sin triaje del asistente"
        texto="Esta orden no vino de un turno pre-agendado por el asistente de IA."
      />
    );
  }
  if (turno.isPending) return <Skeleton className="h-40" />;
  if (turno.isError || !turno.data) {
    return <p className="text-[13px] text-ink-2">No pudimos cargar el turno de origen de esta orden.</p>;
  }
  if (turno.data.triajeId === null) {
    return (
      <EstadoVacio
        icono={Sparkles}
        titulo="Sin triaje del asistente"
        texto="El turno de esta orden no tiene un informe de triaje asociado."
      />
    );
  }
  const { subsistema, severidad, confianza, resumenTecnico } = turno.data;
  return (
    <div className="borde-ia rounded-panel bg-ai-soft-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-ai-titulo">
          <Sparkles className="size-[18px]" aria-hidden="true" />
          <p className="font-display text-[15px] font-semibold">Informe preliminar del asistente</p>
        </div>
        <AiChip />
      </div>
      {severidad !== null && (
        <div className="mt-3 flex flex-wrap gap-2">
          {subsistema && (
            <span className="rounded-full bg-ai-soft-2 px-2.5 py-1 text-[12px] font-semibold text-ai-ink">
              {subsistema.codigo}
            </span>
          )}
          <span className="rounded-full bg-ai-soft-2 px-2.5 py-1 text-[12px] font-semibold text-ai-ink">
            Severidad {severidad}
            {confianza !== null ? ` · ${Math.round(confianza * 100)} %` : ''}
          </span>
        </div>
      )}
      <p className="mt-3 text-[13.5px] leading-relaxed text-ai-ink">
        {resumenTecnico ?? 'El asistente todavía no completó un resumen técnico para esta conversación.'}
      </p>
      <p className="mt-3 text-[12px] leading-relaxed text-ai-ink/80">
        El asistente no propone ítems ni criticidad: eso lo decide siempre el mecánico.
      </p>
    </div>
  );
}

const ETIQUETA_TIPO_CONSUMO = { REPUESTO: 'Repuesto', MANO_OBRA: 'Mano de obra' } as const;

function PestanaConsumos({ ot }: { ot: OrdenTrabajoDetalleDTO }) {
  const items = useItemsDeOt(ot.id);
  const [fotosDe, setFotosDe] = useState<number | null>(null);
  const espera =
    ot.estadoVisible === 'ESPERA_REPUESTOS'
      ? [...ot.historialEstados].reverse().find((e) => e.estadoNuevo === 'ESPERA_REPUESTOS')
      : undefined;

  return (
    <div className="flex flex-col gap-4">
      {espera && (
        <div className="flex items-start gap-3 rounded-control bg-ot-repuestos px-4 py-3.5 text-ot-repuestos-texto">
          <Hourglass className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
          <p className="text-[13.5px] leading-snug">
            <strong className="font-semibold">En espera de repuestos.</strong>{' '}
            {espera.nota ?? 'Sin motivo cargado.'} El vehículo puede salir de piso mientras tanto.
          </p>
        </div>
      )}
      {items.isPending && <Skeleton className="h-40 rounded-card" />}
      {items.isError && (
        <p role="alert" className="text-[13px] text-ink-2">
          No pudimos cargar los consumos de la orden.{' '}
          <button
            type="button"
            className="font-medium text-brand-ink underline"
            onClick={() => items.refetch()}
          >
            Reintentar
          </button>
        </p>
      )}
      {items.isSuccess && items.data.items.length === 0 && (
        <EstadoVacio
          icono={ClipboardList}
          titulo="Sin consumos cargados"
          texto="Los repuestos y la mano de obra que se usan en la reparación se cargan desde el presupuesto aprobado."
        />
      )}
      {items.isSuccess && items.data.items.length > 0 && (
        <div className="overflow-hidden rounded-card border border-line">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-surface-2 text-[12px] font-bold text-ink-2">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Detalle
                </th>
                <th scope="col" className="px-4 py-3">
                  Tipo
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Cant.
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Fotos
                </th>
              </tr>
            </thead>
            <tbody>
              {items.data.items.map((item) => (
                <tr key={item.id} className="border-t border-line-soft">
                  <td className="px-4 py-3 text-ink">{item.descripcion}</td>
                  <td className="px-4 py-3 text-ink-2">{ETIQUETA_TIPO_CONSUMO[item.tipo]}</td>
                  <td className="px-4 py-3 text-right font-mono text-ink">
                    {Number(item.cantidad).toLocaleString('es-AR')}
                    {item.tipo === 'MANO_OBRA' ? ' h' : ''}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`Fotos y observaciones de ${item.descripcion}`}
                      onClick={() => setFotosDe(item.id)}
                    >
                      <Camera aria-hidden="true" />
                      {item.adjuntosCount}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <FotosDelItem ot={ot} itemInicial={fotosDe} onCerrar={() => setFotosDe(null)} />
    </div>
  );
}
