import type { TurnoDTO } from '@taller/shared';
import { Ban, Car, Download, Info, Loader2, Lock, Phone, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useParams } from 'react-router';
import { toast } from 'sonner';
import { AiChip } from '@/components/AiChip';
import { Confirmacion } from '@/components/Confirmacion';
import { EstadoPresupuestoBadge } from '@/components/EstadoPresupuestoBadge';
import { EstadoError } from '@/components/estados/EstadoError';
import { Money } from '@/components/Money';
import { Semaforo } from '@/components/Semaforo';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTurno } from '@/features/agenda/api';
import { useOrdenTrabajo } from '@/features/ordenes/api';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import {
  useAnularPresupuesto,
  useDescargarPresupuestoPdf,
  useEmitirPresupuesto,
  usePresupuesto,
} from '../api';

/** "Triaje del asistente" (app/presupuesto-editor.png): sólo si la OT vino de un turno de AGENTE_IA. */
function TriajeDelAsistente({ turno }: { turno: TurnoDTO | undefined }) {
  if (turno?.origen !== 'AGENTE_IA' || turno.severidad === null) {
    return (
      <div className="borde-ia rounded-panel bg-ai-soft-3 p-5">
        <div className="flex items-center gap-2 text-ai-titulo">
          <Sparkles className="size-[18px]" aria-hidden="true" />
          <p className="font-display text-[15px] font-semibold">Triaje del asistente</p>
        </div>
        <p className="mt-3 text-[13.5px] leading-relaxed text-ai-ink">
          Esta orden no viene de una pre-reserva del asistente de IA: no hay un informe de triaje para
          mostrar.
        </p>
      </div>
    );
  }
  return (
    <div className="borde-ia rounded-panel bg-ai-soft-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-ai-titulo">
          <Sparkles className="size-[18px]" aria-hidden="true" />
          <p className="font-display text-[15px] font-semibold">Triaje del asistente</p>
        </div>
        <AiChip />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {turno.subsistema && (
          <span className="rounded-full bg-ai-soft-2 px-2.5 py-1 text-[12px] font-semibold text-ai-ink">
            {turno.subsistema.codigo}
          </span>
        )}
        <span className="rounded-full bg-ai-soft-2 px-2.5 py-1 text-[12px] font-semibold text-ai-ink">
          Severidad {turno.severidad}
          {turno.confianza !== null ? ` · ${Math.round(turno.confianza * 100)} %` : ''}
        </span>
      </div>
      {turno.resumenTecnico && (
        <p className="mt-3 text-[13.5px] leading-relaxed text-ai-ink">{turno.resumenTecnico}</p>
      )}
      <p className="mt-3 text-[12px] leading-relaxed text-ai-ink/80">
        El asistente no propone ítems ni criticidad: eso lo decide siempre el mecánico.
      </p>
    </div>
  );
}

import { calcularTotales } from '../calculos';
import { DialogoRespuestaTelefonica } from '../components/DialogoRespuestaTelefonica';
import { FormularioRenglonNuevo } from '../components/FormularioRenglonNuevo';
import { RenglonCard } from '../components/RenglonCard';

function CargandoPresupuesto() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Cargando el presupuesto"
      className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_352px] lg:items-start lg:gap-5"
    >
      <div className="flex flex-col gap-4">
        <Skeleton className="h-[88px] rounded-card" />
        <Skeleton className="h-40 rounded-card" />
        <Skeleton className="h-28 rounded-card" />
      </div>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 rounded-panel" />
        <Skeleton className="h-72 rounded-card" />
      </div>
    </div>
  );
}

/**
 * /taller/presupuestos/:id (M5-P7, app/presupuesto-borrador.png): editor de presupuesto dentro del detalle de
 * la OT. Renglones expandibles con criticidad e ítems, totales calculados en el frontend (PR-5) y la emisión
 * con la validación de PR-3.
 */
export function PaginaPresupuesto() {
  const { id } = useParams();
  const presupuestoId = Number(id);
  const yo = useUsuarioActual();
  const consulta = usePresupuesto(presupuestoId);
  const emitir = useEmitirPresupuesto(presupuestoId);
  const anular = useAnularPresupuesto(presupuestoId);
  const descargarPdf = useDescargarPresupuestoPdf();
  const [registrandoRespuesta, setRegistrandoRespuesta] = useState(false);
  const [anulando, setAnulando] = useState(false);
  // El informe de triaje (app/presupuesto-editor.png) sale de la OT → su turno de origen; `enabled` en ambos
  // hooks hace que esperen a `consulta.data`, así no importa el orden en que lleguen las dos consultas.
  const ot = useOrdenTrabajo(consulta.data?.otId ?? null);
  const turnoDeOrigen = useTurno(ot.data?.turnoId ?? null);

  if (consulta.isPending) return <CargandoPresupuesto />;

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
  const editable = detalle.estado === 'BORRADOR';
  const renglones = [...detalle.renglones].sort((a, b) => a.orden - b.orden);
  const totales = calcularTotales(renglones);

  const renglonesSinItems = renglones.filter((r) => r.items.length === 0);
  // Defensivo (PR-3): la criticidad ya es obligatoria desde que se crea el renglón, pero el botón Emitir nunca
  // debe depender sólo de eso.
  const renglonesSinCriticidad = renglones.filter((r) => !r.criticidad);
  const puedeEmitir =
    editable && renglones.length > 0 && renglonesSinItems.length === 0 && renglonesSinCriticidad.length === 0;

  const motivoBloqueo = !editable
    ? 'Este presupuesto ya no está en borrador.'
    : renglones.length === 0
      ? 'Agregá al menos un renglón para poder emitir.'
      : renglonesSinCriticidad.length > 0
        ? 'Asigná la criticidad de cada renglón para poder emitir.'
        : renglonesSinItems.length > 0
          ? 'Agregá al menos un ítem a cada renglón para poder emitir.'
          : undefined;

  const alEmitir = () =>
    emitir.mutate(undefined, {
      onSuccess: () => toast.success('Presupuesto emitido.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });
  const alAnular = () =>
    anular.mutate(undefined, {
      onSuccess: () => {
        setAnulando(false);
        toast.success('Presupuesto anulado. Podés crear uno nuevo desde la orden.');
      },
      onError: (error) => {
        setAnulando(false);
        toast.error(mensajeDeError(error));
      },
    });
  const alDescargarPdf = () =>
    descargarPdf.mutate(presupuestoId, {
      onError: (error) => toast.error(mensajeDeError(error)),
    });

  const totalPorFranja = (valor: string) =>
    Number(totales.totalGeneral) > 0 ? (Number(valor) / Number(totales.totalGeneral)) * 100 : 0;

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_352px] lg:items-start lg:gap-5">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="rounded-card border border-line bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <span
                className="grid size-11 shrink-0 place-items-center rounded-control bg-ink text-white"
                aria-hidden="true"
              >
                <Car className="size-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl font-semibold text-ink">
                    OT-{String(detalle.otId).padStart(6, '0')}
                  </h1>
                  <EstadoPresupuestoBadge estado={detalle.estado} />
                </div>
                {detalle.validoHasta && (
                  <p className="mt-1 text-[13px] text-ink-2">Válido hasta el {detalle.validoHasta}</p>
                )}
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={descargarPdf.isPending}
              onClick={alDescargarPdf}
            >
              {descargarPdf.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              PDF
            </Button>
          </div>
        </div>

        {editable ? (
          <div className="flex items-start gap-3 rounded-control border border-line bg-surface-2 px-4 py-3.5 text-[13.5px] text-ink-2">
            <Info className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
            <p>
              Borrador en edición. Cada renglón necesita una criticidad y al menos un ítem antes de poder
              emitirse.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3 rounded-control bg-brand-soft px-4 py-3.5 text-[13.5px] text-brand-ink sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
              <p>
                {detalle.estado === 'ANULADO'
                  ? 'Presupuesto anulado: ya no tiene validez y queda en el historial de la orden.'
                  : detalle.estado === 'EMITIDO'
                    ? 'Presupuesto emitido: es inmutable. Para corregirlo hay que anularlo y crear uno nuevo.'
                    : 'Presupuesto respondido por el cliente: es inmutable.'}
              </p>
            </div>
            {detalle.estado === 'EMITIDO' && (
              <div className="flex shrink-0 flex-wrap gap-2">
                {yo.rol === 'ADMIN' && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="bg-surface"
                    onClick={() => setRegistrandoRespuesta(true)}
                  >
                    <Phone className="size-4" aria-hidden="true" />
                    Registrar respuesta telefónica
                  </Button>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="bg-surface"
                  onClick={() => setAnulando(true)}
                >
                  <Ban className="size-4" aria-hidden="true" />
                  Anular presupuesto
                </Button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col gap-3">
          {renglones.map((renglon) => (
            <RenglonCard
              key={renglon.id}
              presupuestoId={presupuestoId}
              renglon={renglon}
              editable={editable}
            />
          ))}
        </div>

        {editable && <FormularioRenglonNuevo presupuestoId={presupuestoId} />}
      </div>

      <div className="flex flex-col gap-4">
        <TriajeDelAsistente turno={turnoDeOrigen.data} />

        <div className="rounded-card border border-line bg-surface p-5">
          <p className="text-[13px] text-ink-2">Total del presupuesto</p>
          <Money value={totales.totalGeneral} className="mt-1 block text-[28px] font-semibold text-ink" />

          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-line-soft" aria-hidden="true">
            <span className="bg-semaforo-rojo" style={{ width: `${totalPorFranja(totales.totalRojo)}%` }} />
            <span
              className="bg-semaforo-amarillo"
              style={{ width: `${totalPorFranja(totales.totalAmarillo)}%` }}
            />
            <span className="bg-semaforo-verde" style={{ width: `${totalPorFranja(totales.totalVerde)}%` }} />
          </div>

          <dl className="mt-4 flex flex-col gap-2 border-t border-line-soft pt-4">
            <div className="flex items-center justify-between gap-2">
              <dt>
                <Semaforo criticidad="ROJO" />
              </dt>
              <dd>
                <Money value={totales.totalRojo} className="text-[13.5px] text-ink" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>
                <Semaforo criticidad="AMARILLO" />
              </dt>
              <dd>
                <Money value={totales.totalAmarillo} className="text-[13.5px] text-ink" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt>
                <Semaforo criticidad="VERDE" />
              </dt>
              <dd>
                <Money value={totales.totalVerde} className="text-[13.5px] text-ink" />
              </dd>
            </div>
          </dl>

          <dl className="mt-4 flex flex-col gap-2 border-t border-line-soft pt-4 text-[13.5px]">
            <div className="flex items-center justify-between gap-2 text-ink-2">
              <dt>Repuestos</dt>
              <dd>
                <Money value={totales.totalRepuestos} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 text-ink-2">
              <dt>Mano de obra</dt>
              <dd>
                <Money value={totales.totalManoObra} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 font-semibold text-ink">
              <dt>Total aprobado</dt>
              <dd>
                <Money value={totales.totalAprobado} />
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[12px] leading-relaxed text-ink-2">
            Precios con IVA incluido. Los subtotales y totales se calculan en el servidor.
          </p>

          {editable && (
            <Button
              type="button"
              className="mt-5 w-full"
              disabled={!puedeEmitir || emitir.isPending}
              title={motivoBloqueo}
              onClick={alEmitir}
            >
              Emitir presupuesto
            </Button>
          )}
        </div>
      </div>

      <Confirmacion
        abierta={anulando}
        onAbiertaChange={setAnulando}
        titulo="¿Anular este presupuesto?"
        descripcion="Queda sin validez y el cliente ya no puede responderlo. Para seguir con la orden vas a tener que crear un presupuesto nuevo."
        accion="Anular presupuesto"
        variante="destructive"
        pendiente={anular.isPending}
        onConfirmar={alAnular}
      />

      <DialogoRespuestaTelefonica
        presupuestoId={presupuestoId}
        renglones={renglones}
        abierto={registrandoRespuesta}
        onCerrar={() => setRegistrandoRespuesta(false)}
      />
    </div>
  );
}
