import type { ConfiguracionPublicaDTO, TurnoDTO } from '@taller/shared';
import { Clock } from 'lucide-react';
import { EstadoTurnoBadge } from '@/components/EstadoTurnoBadge';
import { Button } from '@/components/ui/button';
import { formatearDiaConFecha, formatearVencimiento, partesEnElTaller } from '@/lib/fechas';
import { cn } from '@/lib/utils';
import { puedeCancelarElCliente } from '../reglas';

/** Para qué es el turno, con lo que el cliente escribió primero y el subsistema si no escribió nada. */
export const descripcionDelTurno = (turno: TurnoDTO): string =>
  turno.motivo ?? turno.subsistema?.nombre ?? 'Turno';

/** "Mié 18/09 · 14:00": cuándo es el turno, como en app/turnos.png. */
export function etiquetaDelTurno(inicioIso: string): string {
  const { dia, hora } = partesEnElTaller(inicioIso);
  return `${formatearDiaConFecha(dia)} · ${hora}`;
}

interface TarjetaDeTurnoProps {
  turno: TurnoDTO;
  ahora: Date;
  configuracion: ConfiguracionPublicaDTO;
  onCancelar: (turno: TurnoDTO) => void;
}

/** Un turno próximo (app/turnos.png, movil/m-turnos.png): cuándo, qué estado tiene y qué falta para que quede firme. */
export function TarjetaDeTurno({ turno, ahora, configuracion, onCancelar }: TarjetaDeTurnoProps) {
  const preReservado = turno.estado === 'PRE_RESERVADO';
  const cancelable = preReservado || turno.estado === 'CONFIRMADO';
  const delAsistente = turno.origen === 'AGENTE_IA';

  return (
    <article className="rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <time dateTime={turno.inicio} className="font-mono text-[16px] font-bold text-ink">
          {etiquetaDelTurno(turno.inicio)}
        </time>
        <EstadoTurnoBadge estado={turno.estado} />
      </div>
      <p className="mt-2.5 text-[14.5px] text-ink">
        <strong className="font-bold">
          {turno.vehiculo.marca} {turno.vehiculo.modelo} {turno.vehiculo.patente}
        </strong>{' '}
        · {descripcionDelTurno(turno)}
      </p>
      <p className="mt-1.5 text-[13px] leading-snug text-ink-2">
        Puesto {turno.puesto.codigo}.{' '}
        {preReservado
          ? `${delAsistente ? 'Creada por el asistente' : 'Pedida por vos'}: el taller la confirma o se libera sola.`
          : turno.estado === 'INGRESADO'
            ? 'Tu vehículo ya ingresó al taller.'
            : 'Confirmado por el taller.'}
      </p>
      {preReservado && turno.expiraEn && (
        <p
          className={cn(
            'mt-2 flex w-fit items-center gap-1.5 text-[13px] font-semibold',
            delAsistente ? 'text-ai-ink' : 'text-ink-2',
          )}
        >
          <Clock className="size-4" aria-hidden="true" />
          {formatearVencimiento(turno.expiraEn, ahora)}
        </p>
      )}
      {cancelable &&
        (puedeCancelarElCliente(turno.inicio, ahora, configuracion.anticipacionMinimaMin) ? (
          <Button
            type="button"
            variant="outline"
            className="mt-3 w-full lg:h-10 lg:w-auto"
            aria-label={`Cancelar el turno del ${etiquetaDelTurno(turno.inicio)}`}
            onClick={() => onCancelar(turno)}
          >
            Cancelar turno
          </Button>
        ) : (
          <p className="mt-3 rounded-control bg-surface-2 px-3.5 py-2.5 text-[13px] leading-snug text-ink-2">
            Ya no se puede cancelar desde la web. Llamá al taller: {configuracion.telefonoContacto}.
          </p>
        ))}
    </article>
  );
}
