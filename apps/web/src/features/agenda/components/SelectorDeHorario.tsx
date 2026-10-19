import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { partesEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { cn } from '@/lib/utils';
import { useDisponibilidad } from '../api';

interface SelectorDeHorarioProps {
  /** Sin subsistema no hay duración y por lo tanto no hay horarios que ofrecer. */
  subsistemaId: number | null;
  dia: string;
  /** Primer día que se puede elegir (hoy). */
  desde: string;
  onDia: (dia: string) => void;
  /** Instante elegido (ISO); es siempre uno de los que ofrece la API. */
  inicio: string | null;
  onInicio: (inicio: string) => void;
}

/** Día y horarios disponibles para un subsistema: la parte común del alta de mostrador y de reprogramar. */
export function SelectorDeHorario({
  subsistemaId,
  dia,
  desde,
  onDia,
  inicio,
  onInicio,
}: SelectorDeHorarioProps) {
  const disponibilidad = useDisponibilidad(dia, subsistemaId);
  const elegido = inicio ? Date.parse(inicio) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <Label htmlFor="dia-del-turno">Día</Label>
        <input
          id="dia-del-turno"
          type="date"
          min={desde}
          value={dia}
          onChange={(evento) => evento.target.value && onDia(evento.target.value)}
          className="h-12 w-full rounded-control border border-line-input bg-surface px-4 text-[15px] text-ink"
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-sm leading-none font-medium">Horario</span>
        {subsistemaId === null ? (
          <p className="text-[13px] text-ink-2">Elegí primero el motivo para ver los horarios disponibles.</p>
        ) : disponibilidad.isPending ? (
          <div role="status" aria-busy="true" aria-label="Buscando horarios" className="flex flex-wrap gap-2">
            {['a', 'b', 'c', 'd'].map((clave) => (
              <Skeleton key={clave} className="h-11 w-[84px]" />
            ))}
          </div>
        ) : disponibilidad.isError ? (
          <div className="flex flex-col items-start gap-2">
            <p className="text-[13px] text-ink-2">{mensajeDeError(disponibilidad.error)}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => disponibilidad.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : disponibilidad.data.length === 0 ? (
          <p className="text-[13px] text-ink-2">No hay horarios disponibles ese día. Probá con otro.</p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label="Horarios disponibles">
            {disponibilidad.data.map((franja) => {
              const activa = elegido === Date.parse(franja.inicio);
              return (
                <li key={franja.inicio}>
                  <button
                    type="button"
                    aria-pressed={activa}
                    onClick={() => onInicio(franja.inicio)}
                    className={cn(
                      'h-11 min-w-[84px] rounded-control border px-3 font-mono text-[14px] font-semibold transition-colors duration-150',
                      activa
                        ? 'border-brand bg-brand-soft text-brand-ink'
                        : 'border-line-input bg-surface text-ink hover:bg-canvas',
                    )}
                  >
                    {partesEnElTaller(franja.inicio).hora}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
