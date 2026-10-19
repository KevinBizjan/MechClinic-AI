import type { PuestoDTO, TurnoDTO } from '@taller/shared';
import { Sparkles } from 'lucide-react';
import { EstadoTurnoBadge } from '@/components/EstadoTurnoBadge';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { type FilaPuesto, horaDeMinutos, renglonesDeLaFila, type Tramo } from '../grilla';

const plural = (cantidad: number, singular: string, pluralDe: string) =>
  `${cantidad} ${cantidad === 1 ? singular : pluralDe}`;

function Horas({ desde, hasta }: { desde?: number; hasta?: number }) {
  return (
    <div
      className="flex w-12 shrink-0 flex-col justify-between py-1 font-mono text-[12px] text-ink-2"
      aria-hidden="true"
    >
      <span>{desde === undefined ? '' : horaDeMinutos(desde)}</span>
      <span>{hasta === undefined ? '' : horaDeMinutos(hasta)}</span>
    </div>
  );
}

interface ListaDelDiaProps {
  filas: FilaPuesto[];
  habiles: Tramo[];
  dia: string;
  puedeGestionar: boolean;
  confirmandoId: number | null;
  onElegirTurno: (turno: TurnoDTO) => void;
  onElegirHueco: (puesto: PuestoDTO, desdeMin: number) => void;
  onConfirmar: (turno: TurnoDTO) => void;
  onRechazar: (turno: TurnoDTO) => void;
}

/** En móvil la grilla pasa a una lista por puesto, un renglón por turno con su rango horario (movil/m-agenda.png). */
export function ListaDelDia({
  filas,
  habiles,
  dia,
  puedeGestionar,
  confirmandoId,
  onElegirTurno,
  onElegirHueco,
  onConfirmar,
  onRechazar,
}: ListaDelDiaProps) {
  return (
    <div className="flex flex-col gap-5">
      {filas.map((fila) => {
        const renglones = renglonesDeLaFila(fila, habiles, dia);
        const bloqueos = renglones.filter((renglon) => renglon.tipo === 'bloqueo').length;
        const resumen = [
          fila.turnos.length > 0 || bloqueos === 0 ? plural(fila.turnos.length, 'turno', 'turnos') : null,
          bloqueos > 0 ? plural(bloqueos, 'bloqueo', 'bloqueos') : null,
        ]
          .filter(Boolean)
          .join(' y ');

        return (
          <section key={fila.puesto.id} aria-label={`Puesto ${fila.puesto.codigo}`}>
            <header className="mb-2 flex items-baseline gap-2">
              <h2 className="font-display text-[17px] font-bold text-ink">{fila.puesto.codigo}</h2>
              <span className="min-w-0 flex-1 truncate text-[13px] text-ink-2">{fila.puesto.nombre}</span>
              <span className="shrink-0 text-[13px] text-ink-2">{resumen}</span>
            </header>

            {renglones.length === 0 ? (
              <p className="rounded-card border border-dashed border-line-input px-4 py-3 text-[13.5px] text-ink-2">
                Libre todo el día.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {renglones.map((renglon) => {
                  if (renglon.tipo === 'libre') {
                    const texto = `Libre hasta ${horaDeMinutos(renglon.tramo.hastaMin)}`;
                    return (
                      <li key={`libre-${renglon.tramo.desdeMin}`} className="flex gap-3">
                        <Horas desde={renglon.tramo.desdeMin} />
                        {puedeGestionar ? (
                          <button
                            type="button"
                            aria-label={`${texto}: nuevo turno en ${fila.puesto.codigo} a las ${horaDeMinutos(renglon.tramo.desdeMin)}`}
                            onClick={() => onElegirHueco(fila.puesto, renglon.tramo.desdeMin)}
                            className="min-h-11 flex-1 rounded-card border border-dashed border-line-input px-4 text-left text-[13.5px] text-ink-2 hover:bg-surface"
                          >
                            {texto}
                          </button>
                        ) : (
                          <p className="flex min-h-11 flex-1 items-center rounded-card border border-dashed border-line-input px-4 text-[13.5px] text-ink-2">
                            {texto}
                          </p>
                        )}
                      </li>
                    );
                  }

                  if (renglon.tipo === 'bloqueo') {
                    return (
                      <li key={`bloqueo-${renglon.bloqueo.id}`} className="flex gap-3">
                        <Horas desde={renglon.tramo.desdeMin} hasta={renglon.tramo.hastaMin} />
                        <p className="flex min-h-14 flex-1 items-center rounded-card border border-turno-bloqueo-borde bg-turno-bloqueo px-4 text-[14px] font-bold text-turno-bloqueo-texto">
                          Bloqueo · {renglon.bloqueo.motivo}
                        </p>
                      </li>
                    );
                  }

                  const { turno } = renglon;
                  const preReservado = turno.estado === 'PRE_RESERVADO';
                  const delAsistente = turno.origen === 'AGENTE_IA';
                  return (
                    <li key={turno.id} className="flex gap-3">
                      <Horas desde={renglon.tramo.desdeMin} hasta={renglon.tramo.hastaMin} />
                      <article
                        className={cn(
                          'min-w-0 flex-1 rounded-card bg-surface shadow-card',
                          preReservado
                            ? 'border-[1.5px] border-dashed border-turno-prereservado-borde'
                            : turno.estado === 'EXPIRADO'
                              ? 'border-[1.5px] border-dashed border-turno-expirado-borde'
                              : 'border border-line',
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => onElegirTurno(turno)}
                          className="block min-h-14 w-full rounded-card p-3.5 text-left"
                        >
                          <span className="flex items-center justify-between gap-2">
                            <PatenteBadge patente={turno.vehiculo.patente} className="text-[12px]" />
                            <EstadoTurnoBadge estado={turno.estado} />
                          </span>
                          <span className="mt-2 flex items-start gap-1.5 text-[14px] text-ink">
                            {delAsistente && (
                              <Sparkles className="mt-0.5 size-4 shrink-0 text-ai" aria-hidden="true" />
                            )}
                            <span>
                              <strong className="font-semibold">
                                {turno.vehiculo.marca} {turno.vehiculo.modelo}
                              </strong>
                              {turno.motivo && ` · ${turno.motivo}`}
                            </span>
                          </span>
                        </button>
                        {preReservado && puedeGestionar && (
                          <div className="grid grid-cols-2 gap-2 px-3.5 pb-3.5">
                            <Button
                              size="lg"
                              variant={delAsistente ? 'ai' : 'default'}
                              disabled={confirmandoId === turno.id}
                              aria-label={`Confirmar la pre-reserva de ${turno.vehiculo.patente}`}
                              onClick={() => onConfirmar(turno)}
                            >
                              Confirmar
                            </Button>
                            <Button
                              size="lg"
                              variant="outline"
                              aria-label={`Rechazar la pre-reserva de ${turno.vehiculo.patente}`}
                              onClick={() => onRechazar(turno)}
                            >
                              Rechazar
                            </Button>
                          </div>
                        )}
                      </article>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
