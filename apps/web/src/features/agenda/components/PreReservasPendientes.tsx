import type { TurnoDTO } from '@taller/shared';
import { Clock, Sparkles } from 'lucide-react';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { formatearDiaDeLaSemana, formatearVencimiento, partesEnElTaller } from '@/lib/fechas';
import { cn } from '@/lib/utils';

/** "Hoy 15:30" o "Vie 18 10:00": cuándo es el turno, sin repetir el día de la semana de hoy. */
export function etiquetaDeInicio(inicioIso: string, hoy: string): string {
  const { dia, hora } = partesEnElTaller(inicioIso);
  if (dia === hoy) return `Hoy ${hora}`;
  const texto = formatearDiaDeLaSemana(dia);
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)} ${hora}`;
}

interface PreReservasPendientesProps {
  preReservas: TurnoDTO[];
  hoy: string;
  ahora: Date;
  /** Sólo el ADMIN confirma; el resto las ve. */
  puedeConfirmar: boolean;
  confirmandoId: number | null;
  onConfirmar: (turno: TurnoDTO) => void;
  onVer: (turno: TurnoDTO) => void;
}

/**
 * Pre-reservas por confirmar (app/agenda.png): las del asistente van con el borde animado y el violeta de la IA;
 * las que pidió el cliente por la web, con el estilo común. Vencen solas si nadie las confirma.
 */
export function PreReservasPendientes({
  preReservas,
  hoy,
  ahora,
  puedeConfirmar,
  confirmandoId,
  onConfirmar,
  onVer,
}: PreReservasPendientesProps) {
  if (preReservas.length === 0) return null;
  const hayDelAsistente = preReservas.some((turno) => turno.origen === 'AGENTE_IA');

  return (
    <section aria-labelledby="titulo-pre-reservas" className="mt-5">
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
        <span
          className={cn(
            'grid size-7 place-items-center rounded-compacto text-white',
            hayDelAsistente ? 'bg-ai' : 'bg-ink',
          )}
        >
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <h2 id="titulo-pre-reservas" className="font-display text-[17px] font-semibold text-ink">
          Pre-reservas por confirmar
        </h2>
        <span className="text-[13px] text-ink-2">Vencen solas si nadie las confirma</span>
      </div>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {preReservas.map((turno) => {
          const delAsistente = turno.origen === 'AGENTE_IA';
          return (
            <li
              key={turno.id}
              className={cn(
                'rounded-card bg-surface p-4',
                delAsistente ? 'borde-ia' : 'border border-line shadow-card',
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 truncate text-[15px] font-semibold text-ink">
                  {turno.vehiculo.marca} {turno.vehiculo.modelo}
                </span>
                <PatenteBadge patente={turno.vehiculo.patente} className="shrink-0 text-[12px]" />
              </div>
              <p className="mt-2 text-[13px] text-ink-2">
                {etiquetaDeInicio(turno.inicio, hoy)} · {turno.puesto.codigo}
                {turno.subsistema && ` · ${turno.subsistema.codigo}`}
              </p>
              <div className="mt-3 flex items-center gap-2">
                {turno.expiraEn && (
                  <span
                    className={cn(
                      'mr-auto inline-flex items-center gap-1.5 text-[13px] font-semibold',
                      delAsistente ? 'text-ai-ink' : 'text-ink-2',
                    )}
                  >
                    <Clock className="size-4" aria-hidden="true" />
                    {formatearVencimiento(turno.expiraEn, ahora)}
                  </span>
                )}
                {puedeConfirmar && (
                  <Button
                    size="sm"
                    variant={delAsistente ? 'ai' : 'default'}
                    disabled={confirmandoId === turno.id}
                    aria-label={`Confirmar la pre-reserva de ${turno.vehiculo.patente}`}
                    onClick={() => onConfirmar(turno)}
                  >
                    Confirmar
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  aria-label={`Ver la pre-reserva de ${turno.vehiculo.patente}`}
                  onClick={() => onVer(turno)}
                >
                  Ver
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
