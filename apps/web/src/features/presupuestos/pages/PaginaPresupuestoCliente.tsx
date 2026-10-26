import type { Criticidad, DecisionRenglon, RenglonPresupuestoDTO } from '@taller/shared';
import { CRITICIDADES } from '@taller/shared';
import { Check, Download, Loader2, X } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { EstadoOtBadge } from '@/components/EstadoOtBadge';
import { EstadoError } from '@/components/estados/EstadoError';
import { Money } from '@/components/Money';
import { PatenteBadge } from '@/components/PatenteBadge';
import { CRITICIDAD_INFO, Semaforo } from '@/components/Semaforo';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useOrdenTrabajo } from '@/features/ordenes/api';
import { sumarMontos } from '@/lib/dinero';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useDescargarPresupuestoPdf, usePresupuesto, useResponderPresupuesto } from '../api';
import { calcularSubtotalRenglon, calcularTotales } from '../calculos';

function CargandoPresupuestoCliente() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Cargando el presupuesto"
      className="flex flex-col gap-3 pb-28"
    >
      <Skeleton className="h-44 rounded-card" />
      <Skeleton className="h-24 rounded-card" />
      <Skeleton className="h-28 rounded-card" />
      <Skeleton className="h-28 rounded-card" />
    </div>
  );
}

const CLAVE_TOTAL: Record<Criticidad, 'totalRojo' | 'totalAmarillo' | 'totalVerde'> = {
  ROJO: 'totalRojo',
  AMARILLO: 'totalAmarillo',
  VERDE: 'totalVerde',
};

interface TarjetaRenglonProps {
  renglon: RenglonPresupuestoDTO;
  /** `undefined` mientras el cliente no decidió nada todavía en esta sesión (no se mandó aún). */
  decisionLocal: DecisionRenglon | undefined;
  onDecidir: (decision: 'APROBADO' | 'RECHAZADO') => void;
  /** El presupuesto ya no es EMITIDO: la respuesta ya se envió, se muestra de sólo lectura. */
  respondido: boolean;
}

function TarjetaRenglon({ renglon, decisionLocal, onDecidir, respondido }: TarjetaRenglonProps) {
  const decision = respondido ? renglon.decision : decisionLocal;
  return (
    <div className="rounded-card border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 flex-1 font-display text-[15.5px] font-semibold text-ink">
          {renglon.descripcion}
        </h3>
        <Money
          value={calcularSubtotalRenglon(renglon)}
          className="shrink-0 text-right text-[14.5px] font-semibold text-ink"
        />
      </div>
      <p className="mt-0.5 text-[12.5px] text-ink-2">
        {renglon.items.length} {renglon.items.length === 1 ? 'ítem' : 'ítems'}
      </p>

      {respondido ? (
        <p className="mt-2.5 text-[13.5px] font-semibold text-ink">
          {renglon.decision === 'APROBADO' ? 'Aprobado: pasa a la orden de trabajo' : 'Rechazado'}
        </p>
      ) : (
        <div className="mt-3 flex gap-2.5">
          <Button
            type="button"
            variant={decision === 'APROBADO' ? 'default' : 'outline'}
            aria-pressed={decision === 'APROBADO'}
            className="flex-1"
            onClick={() => onDecidir('APROBADO')}
          >
            <Check className="size-4" aria-hidden="true" />
            Aprobar
          </Button>
          <Button
            type="button"
            variant={decision === 'RECHAZADO' ? 'destructive' : 'outline'}
            aria-pressed={decision === 'RECHAZADO'}
            className="flex-1"
            onClick={() => onDecidir('RECHAZADO')}
          >
            <X className="size-4" aria-hidden="true" />
            Rechazar
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * /cliente/presupuestos/:id (M5-P8, movil/m-presupuesto*.png): presupuesto emitido agrupado por criticidad
 * (🔴 primero), con un toggle aprobar/rechazar por renglón, el resumen "vas a aprobar $X" en vivo y el envío
 * único de la respuesta (PR-2).
 */
export function PaginaPresupuestoCliente() {
  const { id } = useParams();
  const presupuestoId = Number(id);
  const consulta = usePresupuesto(presupuestoId);
  const ot = useOrdenTrabajo(consulta.data?.otId ?? null);
  const responder = useResponderPresupuesto(presupuestoId);
  const descargarPdf = useDescargarPresupuestoPdf();
  const [decisiones, setDecisiones] = useState<Map<number, 'APROBADO' | 'RECHAZADO'>>(new Map());

  if (consulta.isPending || (consulta.data && ot.isPending)) return <CargandoPresupuestoCliente />;

  if (consulta.isError || !consulta.data) {
    const error = consulta.error;
    return (
      <EstadoError
        titulo="No pudimos cargar el presupuesto"
        texto="Los totales se calculan en el servidor y no llegaron. No se aprobó ni se rechazó nada."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => consulta.refetch()}
      />
    );
  }

  const detalle = consulta.data;
  const renglones = [...detalle.renglones].sort((a, b) => a.orden - b.orden);
  const totales = calcularTotales(renglones);

  const respondido = detalle.estado !== 'EMITIDO' && detalle.estado !== 'BORRADOR';

  if (detalle.estado === 'BORRADOR' || detalle.estado === 'VENCIDO' || detalle.estado === 'ANULADO') {
    const texto =
      detalle.estado === 'BORRADOR'
        ? 'El taller todavía está armando este presupuesto. Te vamos a avisar en cuanto esté listo para que lo revises.'
        : detalle.estado === 'VENCIDO'
          ? 'Este presupuesto venció sin respuesta. Consultá con el taller si todavía querés avanzar.'
          : 'Este presupuesto fue anulado por el taller.';
    return (
      <div className="rounded-card border border-line bg-surface p-5 text-center">
        <p className="text-[14px] text-ink-2">{texto}</p>
      </div>
    );
  }

  const decisionDe = (renglonId: number): 'APROBADO' | 'RECHAZADO' | undefined => decisiones.get(renglonId);
  const decidir = (renglonId: number, decision: 'APROBADO' | 'RECHAZADO') =>
    setDecisiones((previas) => {
      const siguientes = new Map(previas);
      if (siguientes.get(renglonId) === decision) siguientes.delete(renglonId);
      else siguientes.set(renglonId, decision);
      return siguientes;
    });
  const aprobarTodo = () => setDecisiones(new Map(renglones.map((r) => [r.id, 'APROBADO'])));

  const faltan = respondido ? 0 : renglones.filter((r) => !decisiones.has(r.id)).length;
  const completo = !respondido && renglones.length > 0 && faltan === 0;
  const totalAAprobar = respondido
    ? totales.totalAprobado
    : sumarMontos(
        renglones.filter((r) => decisiones.get(r.id) === 'APROBADO').map((r) => calcularSubtotalRenglon(r)),
      );

  const confirmar = () => {
    if (!completo) return;
    responder.mutate(
      { decisiones: Array.from(decisiones, ([renglonId, decision]) => ({ renglonId, decision })) },
      {
        onSuccess: () => toast.success('Enviaste tu respuesta.'),
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  const alDescargarPdf = () =>
    descargarPdf.mutate(presupuestoId, {
      onError: (error) => toast.error(mensajeDeError(error)),
    });

  const aprobados = renglones.filter((r) => r.decision === 'APROBADO').length;
  const mensajeRespondido =
    aprobados === 0
      ? 'Rechazaste todos los trabajos.'
      : `Aprobaste ${aprobados} de ${renglones.length} ${renglones.length === 1 ? 'trabajo' : 'trabajos'}.`;

  return (
    <div className="flex flex-col gap-3 pb-28">
      <div className="rounded-card border border-line bg-surface p-4">
        {ot.data && (
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[12.5px] text-ink-2">
              OT-{String(detalle.otId).padStart(6, '0')}
            </span>
            <div className="flex items-center gap-2">
              <EstadoOtBadge estado={ot.data.estadoVisible} />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Descargar PDF del presupuesto"
                disabled={descargarPdf.isPending}
                onClick={alDescargarPdf}
              >
                {descargarPdf.isPending ? (
                  <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Download className="size-4" aria-hidden="true" />
                )}
              </Button>
            </div>
          </div>
        )}
        {ot.data && (
          <div className="mt-2 flex items-center gap-2">
            <PatenteBadge patente={ot.data.vehiculo.patente} />
            <span className="text-[14px] text-ink-2">
              {ot.data.vehiculo.marca} {ot.data.vehiculo.modelo}
            </span>
          </div>
        )}
        <Money value={totales.totalGeneral} className="mt-3 block text-[28px] font-semibold text-ink" />
        <p className="text-[12.5px] text-ink-2">total del presupuesto</p>
        <p className="mt-2 text-[13px] leading-relaxed text-ink-2">
          Precios con IVA incluido.{' '}
          {respondido ? 'Gracias por responder.' : 'Respondé todos los trabajos para confirmar.'}
        </p>
      </div>

      {respondido && (
        <div className="rounded-control bg-brand-soft px-4 py-3.5 text-[13.5px] text-brand-ink">
          <p>
            <strong className="font-semibold">Enviaste tu respuesta:</strong> {mensajeRespondido}{' '}
            {aprobados > 0 ? 'La orden pasó a en reparación.' : 'La orden fue cancelada.'}
          </p>
        </div>
      )}

      {CRITICIDADES.map((criticidad) => {
        const deEstaCriticidad = renglones.filter((r) => r.criticidad === criticidad);
        if (deEstaCriticidad.length === 0) return null;
        const info = CRITICIDAD_INFO[criticidad];
        return (
          <div key={criticidad} className="flex flex-col gap-3">
            <div className={cn('rounded-card px-4 py-3', info.fondoSuave)}>
              <div className="flex items-center justify-between gap-2">
                <Semaforo criticidad={criticidad} />
                <Money
                  value={totales[CLAVE_TOTAL[criticidad]]}
                  className={cn('text-[13.5px] font-semibold', info.textoSuave)}
                />
              </div>
              <p className={cn('mt-1 text-[12.5px]', info.textoSuave)}>{info.explicacion}</p>
            </div>
            {deEstaCriticidad.map((renglon) => (
              <TarjetaRenglon
                key={renglon.id}
                renglon={renglon}
                decisionLocal={decisionDe(renglon.id)}
                onDecidir={(decision) => decidir(renglon.id, decision)}
                respondido={respondido}
              />
            ))}
          </div>
        );
      })}

      <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-30 border-t border-line bg-surface px-4 py-3">
        <div className="mx-auto flex max-w-[560px] items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[12px] text-ink-2">Vas a aprobar</p>
            <p className="truncate text-[15px] font-semibold text-ink">
              <Money value={totalAAprobar} /> de <Money value={totales.totalGeneral} />
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={respondido || renglones.length === 0}
              onClick={aprobarTodo}
            >
              Aprobar todo
            </Button>
            <Button type="button" size="sm" disabled={!completo || responder.isPending} onClick={confirmar}>
              {respondido ? 'Respuesta enviada' : completo ? 'Confirmar respuesta' : `Respondé ${faltan} más`}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
