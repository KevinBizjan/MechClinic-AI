import type { OrigenTurno, TurnoDTO } from '@taller/shared';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { EstadoTurnoBadge } from '@/components/EstadoTurnoBadge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { formatearDiaDeLaSemana, partesEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { cn } from '@/lib/utils';
import { useConfirmarTurno, useMarcarAusente, useTurno } from '../api';

const ORIGEN: Record<OrigenTurno, string> = {
  AGENTE_IA: 'Asistente IA',
  WEB_CLIENTE: 'Web',
  MOSTRADOR: 'Mostrador',
};

interface PanelTurnoProps {
  /** Lo que ya se sabe del turno al abrirlo; el panel lo mantiene al día con la API. */
  turno: TurnoDTO;
  /** El día que muestra la grilla: el horario del turno sólo lleva fecha si es de otro día. */
  diaDeLaGrilla: string;
  ahora: Date;
  /** Sólo el ADMIN gestiona turnos; el mecánico los ve. */
  puedeGestionar: boolean;
  /** En móvil es una hoja inferior sobre la pantalla; en escritorio, un panel lateral que la deja a la vista. */
  movil: boolean;
  onCerrar: () => void;
  onReprogramar: (turno: TurnoDTO) => void;
  onRecibir: (turno: TurnoDTO) => void;
  onCancelar: (turno: TurnoDTO) => void;
  onOfrecerNuevoHorario: (turno: TurnoDTO) => void;
}

function Dato({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5 text-[14px]">
      <dt className="shrink-0 text-ink-2">{etiqueta}</dt>
      <dd className="min-w-0 text-right font-semibold text-ink">{valor}</dd>
    </div>
  );
}

/** Lo que hay que saber de cómo nació el turno y de qué falta para que quede firme (app/agenda-turno-detalle.png). */
function Nota({ turno }: { turno: TurnoDTO }) {
  const delAsistente = turno.origen === 'AGENTE_IA';
  const quien = delAsistente ? 'Creada por el asistente.' : 'Pedida por el cliente desde la web.';

  if (turno.estado === 'PRE_RESERVADO' && (delAsistente || turno.origen === 'WEB_CLIENTE')) {
    return (
      <p
        className={cn(
          'rounded-card p-3.5 text-[13.5px] leading-snug',
          delAsistente ? 'bg-ai-soft text-ai-ink' : 'bg-surface-2 text-ink-2',
        )}
      >
        <strong className="font-semibold">{quien}</strong> Requiere confirmación del taller.
      </p>
    );
  }
  if (turno.estado === 'EXPIRADO') {
    return (
      <p
        className={cn(
          'rounded-card p-3.5 text-[13.5px] leading-snug',
          delAsistente ? 'bg-ai-soft text-ai-ink' : 'bg-surface-2 text-ink-2',
        )}
      >
        {delAsistente && <strong className="font-semibold">Creada por el asistente. </strong>}
        La pre-reserva venció sin confirmación del taller. El puesto quedó libre.
      </p>
    );
  }
  return null;
}

/** Panel con los datos de un turno y sus acciones: confirmar, reprogramar, cancelar, marcar ausente. */
export function PanelTurno({
  turno: inicial,
  diaDeLaGrilla,
  ahora,
  puedeGestionar,
  movil,
  onCerrar,
  onReprogramar,
  onRecibir,
  onCancelar,
  onOfrecerNuevoHorario,
}: PanelTurnoProps) {
  const consulta = useTurno(inicial.id, inicial);
  const turno = consulta.data ?? inicial;
  const confirmar = useConfirmarTurno();
  const marcarAusente = useMarcarAusente();

  const inicio = partesEnElTaller(turno.inicio);
  const fin = partesEnElTaller(turno.fin);
  const horario = `${inicio.hora} a ${fin.hora}`;
  const delAsistente = turno.origen === 'AGENTE_IA';
  const antesDelTurno = ahora.getTime() < Date.parse(turno.inicio);
  const ocupado = confirmar.isPending || marcarAusente.isPending;

  const confirmarTurno = () =>
    confirmar.mutate(turno.id, {
      onSuccess: () => toast.success('Turno confirmado. Se le avisó al cliente.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });
  const ausente = () =>
    marcarAusente.mutate(turno.id, {
      onSuccess: () => toast.success('Turno marcado como ausente.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });

  return (
    <Sheet open modal={movil} onOpenChange={(abierto) => !abierto && onCerrar()}>
      <SheetContent
        side={movil ? 'bottom' : 'right'}
        overlay={movil}
        showCloseButton={false}
        // Sin modal, un clic afuera (otro turno de la grilla) no la cierra: ese clic ya cambia de turno.
        onInteractOutside={(evento) => evento.preventDefault()}
        className={cn(
          'gap-0 bg-surface p-5',
          movil
            ? 'max-h-[85dvh] overflow-y-auto rounded-t-modal'
            : 'w-[352px] max-w-[352px] border-l border-line shadow-[-12px_0_32px_-16px_rgb(20_22_26/0.25)] lg:top-16 lg:h-[calc(100dvh-4rem)]',
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <EstadoTurnoBadge estado={turno.estado} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="-mt-2 -mr-2"
            aria-label="Cerrar el detalle"
            onClick={onCerrar}
          >
            <X className="size-5" aria-hidden="true" />
          </Button>
        </div>

        <SheetTitle className="mt-2 font-display text-xl font-semibold text-ink">
          {turno.vehiculo.marca} {turno.vehiculo.modelo} · {turno.vehiculo.patente}
        </SheetTitle>
        <SheetDescription className="sr-only">Datos y acciones del turno</SheetDescription>

        <dl className="mt-3">
          <Dato
            etiqueta="Cliente"
            valor={
              turno.cliente.apellido
                ? `${turno.cliente.nombre} ${turno.cliente.apellido}`
                : turno.cliente.nombre
            }
          />
          <Dato etiqueta="Puesto" valor={turno.puesto.codigo} />
          <Dato
            etiqueta="Horario"
            valor={
              inicio.dia === diaDeLaGrilla ? horario : `${formatearDiaDeLaSemana(inicio.dia)} ${horario}`
            }
          />
          <Dato etiqueta="Motivo" valor={turno.motivo ?? 'Sin detalle'} />
          <Dato etiqueta="Subsistema" valor={turno.subsistema?.codigo ?? 'Sin definir'} />
          <Dato etiqueta="Origen" valor={ORIGEN[turno.origen]} />
          {delAsistente && turno.severidad !== null && (
            <>
              <Dato etiqueta="Severidad" valor={turno.severidad} />
              {turno.confianza !== null && (
                <Dato etiqueta="Confianza" valor={`${Math.round(turno.confianza * 100)} %`} />
              )}
            </>
          )}
        </dl>

        <div className="mt-4">
          <Nota turno={turno} />
        </div>

        {puedeGestionar && (
          <div className="mt-auto flex flex-col gap-2 pt-6">
            {turno.estado === 'PRE_RESERVADO' && (
              <>
                <Button
                  size="lg"
                  variant={delAsistente ? 'ai' : 'default'}
                  disabled={ocupado}
                  onClick={confirmarTurno}
                >
                  Confirmar turno
                </Button>
                <Button size="lg" variant="outline" disabled={ocupado} onClick={() => onReprogramar(turno)}>
                  Reprogramar
                </Button>
                <Button size="lg" variant="outline" disabled={ocupado} onClick={() => onCancelar(turno)}>
                  Rechazar pre-reserva
                </Button>
              </>
            )}
            {turno.estado === 'CONFIRMADO' && (
              <>
                <Button size="lg" disabled={ocupado} onClick={() => onRecibir(turno)}>
                  Recibir vehículo
                </Button>
                <Button size="lg" variant="outline" disabled={ocupado} onClick={() => onReprogramar(turno)}>
                  Reprogramar
                </Button>
                <Button size="lg" variant="outline" disabled={ocupado || antesDelTurno} onClick={ausente}>
                  Marcar ausente
                </Button>
                {antesDelTurno && (
                  <p className="-mt-1 text-center text-[12.5px] text-ink-2">
                    Se habilita a la hora del turno.
                  </p>
                )}
                <Button size="lg" variant="outline" disabled={ocupado} onClick={() => onCancelar(turno)}>
                  Cancelar turno
                </Button>
              </>
            )}
            {turno.estado === 'EXPIRADO' && (
              <Button size="lg" onClick={() => onOfrecerNuevoHorario(turno)}>
                Ofrecer un nuevo horario
              </Button>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
