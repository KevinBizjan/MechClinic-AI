import type { TurnoDTO } from '@taller/shared';
import { EstadoTurnoBadge } from '@/components/EstadoTurnoBadge';
import { formatearFecha } from '@/lib/fechas';
import { descripcionDelTurno } from './TarjetaDeTurno';

/** Los turnos que ya cerraron, uno por renglón (app/turnos.png, movil/m-turnos.png). */
export function TurnosAnteriores({ turnos }: { turnos: TurnoDTO[] }) {
  return (
    <ul
      aria-label="Turnos anteriores"
      className="rounded-card border border-line bg-surface px-4 shadow-card"
    >
      {turnos.map((turno) => (
        <li
          key={turno.id}
          className="flex min-h-14 items-center gap-3 border-b border-line-soft py-2.5 last:border-b-0"
        >
          <time dateTime={turno.inicio} className="w-[88px] shrink-0 font-mono text-[12.5px] text-ink-2">
            {formatearFecha(turno.inicio)}
          </time>
          <span className="min-w-0 flex-1 truncate text-[14px] text-ink">{descripcionDelTurno(turno)}</span>
          <EstadoTurnoBadge estado={turno.estado} className="shrink-0" />
        </li>
      ))}
    </ul>
  );
}
