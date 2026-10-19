import type { PuestoDTO, TurnoDTO } from '@taller/shared';
import { Plus, Sparkles } from 'lucide-react';
import { Fragment } from 'react';
import { coloresDelEstadoDeTurno, ETIQUETA_ESTADO_TURNO } from '@/components/EstadoTurnoBadge';
import { partesEnElTaller } from '@/lib/fechas';
import { cn } from '@/lib/utils';
import {
  columnasDe,
  columnasLibres,
  describirTramos,
  type EscalaGrilla,
  type FilaPuesto,
  horaDeMinutos,
  primerMinutoReservable,
  type Tramo,
  tramoDeInstantes,
  tramosNoHabiles,
} from '../grilla';

// Cada hora ocupa como mínimo esto: un día de 10 horas entra entero en una tablet de 1024 px; con más horas la
// grilla se desplaza dentro de su tarjeta en vez de apretarse.
const ANCHO_MINIMO_DE_HORA_PX = 56;
const ALTO_CABECERA_PX = 41;
const ALTO_FILA_PX = 85;

const hora = (iso: string) => partesEnElTaller(iso).hora;

const LEYENDA = ['PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO', 'COMPLETADO', 'EXPIRADO'] as const;

interface GrillaDelDiaProps {
  filas: FilaPuesto[];
  habiles: Tramo[];
  escala: EscalaGrilla;
  dia: string;
  ahora: Date;
  /** El turno abierto en el panel, resaltado en la grilla. */
  turnoAbiertoId: number | null;
  /** Sólo el ADMIN carga turnos: sin permiso no hay huecos clicables. */
  puedeCrear: boolean;
  onElegirTurno: (turno: TurnoDTO) => void;
  onElegirHueco: (puesto: PuestoDTO, desdeMin: number) => void;
}

/**
 * Grilla del día (app/agenda.png): una fila por puesto y una columna por cada `granularidad` minutos, con CSS Grid
 * (docs/01 §2, sin librería de calendario). Los turnos son bloques por estado, los bloqueos van sombreados, lo que
 * cae fuera del horario hábil se raya y un clic en un hueco libre abre el alta.
 */
export function GrillaDelDia({
  filas,
  habiles,
  escala,
  dia,
  ahora,
  turnoAbiertoId,
  puedeCrear,
  onElegirTurno,
  onElegirHueco,
}: GrillaDelDiaProps) {
  const noHabiles = tramosNoHabiles(escala, habiles);
  // Los cortes del medio del día (el mediodía); lo de los extremos queda fuera de la escala y no se nombra.
  const cortes = noHabiles.filter(
    (tramo) => tramo.desdeMin > escala.inicioMin && tramo.hastaMin < escala.finMin,
  );
  const primerMinuto = primerMinutoReservable(dia, ahora);
  const columnasPorHora = 60 / escala.pasoMin;
  const anchoMinimoDeColumna = ANCHO_MINIMO_DE_HORA_PX / columnasPorHora;

  return (
    <section
      aria-label="Agenda del día"
      className="overflow-hidden rounded-panel border border-line bg-surface shadow-card"
    >
      <div className="overflow-x-auto">
        <div
          className="grid [--col-puesto:112px] xl:[--col-puesto:132px]"
          style={{
            gridTemplateColumns: `var(--col-puesto) repeat(${escala.columnas}, minmax(${anchoMinimoDeColumna}px, 1fr))`,
            gridTemplateRows: `${ALTO_CABECERA_PX}px repeat(${filas.length}, minmax(${ALTO_FILA_PX}px, auto))`,
          }}
        >
          <div
            className="sticky left-0 z-20 flex items-center bg-surface-2 px-3 text-[11px] font-bold tracking-[.08em] xl:px-4 text-ink-2 uppercase"
            style={{ gridRow: 1, gridColumn: 1 }}
          >
            Puesto
          </div>
          {escala.horas.map(({ hora: marca, columna }) => (
            <div
              key={marca}
              className="flex items-center border-l border-line-soft bg-surface-2 px-2 font-mono text-[11.5px] text-ink-2"
              style={{ gridRow: 1, gridColumn: `${columna + 2} / span ${columnasPorHora}` }}
            >
              {marca}
            </div>
          ))}

          {filas.map((fila, indice) => {
            const renglon = indice + 2;
            const libres = puedeCrear ? columnasLibres(escala, fila, habiles, primerMinuto, dia) : [];
            return (
              <Fragment key={fila.puesto.id}>
                <div
                  className="sticky left-0 z-20 flex flex-col justify-center border-t border-line-soft bg-surface px-3 xl:px-4"
                  style={{ gridRow: renglon, gridColumn: 1 }}
                >
                  <span className="font-display text-[15px] font-bold text-ink">{fila.puesto.codigo}</span>
                  <span className="truncate text-[12.5px] text-ink-2">{fila.puesto.nombre}</span>
                </div>
                {/* Fondo de la fila: el borde de arriba y una línea por cada hora. */}
                <div
                  aria-hidden="true"
                  className="border-t border-line-soft"
                  style={{
                    gridRow: renglon,
                    gridColumn: '2 / -1',
                    backgroundImage:
                      'linear-gradient(to right, transparent calc(100% - 1px), var(--color-line-soft) 0)',
                    backgroundSize: `${100 / escala.horas.length}% 100%`,
                  }}
                />

                {libres.map((columna) => {
                  const desdeMin = escala.inicioMin + columna * escala.pasoMin;
                  return (
                    <button
                      key={`libre-${columna}`}
                      type="button"
                      aria-label={`Nuevo turno en ${fila.puesto.codigo} a las ${horaDeMinutos(desdeMin)}`}
                      onClick={() => onElegirHueco(fila.puesto, desdeMin)}
                      className="group z-[3] grid place-items-center rounded-compacto text-brand transition-colors duration-150 hover:bg-brand-soft focus-visible:bg-brand-soft"
                      style={{ gridRow: renglon, gridColumn: columna + 2 }}
                    >
                      <Plus
                        className="size-4 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}

                {fila.bloqueos.map(({ bloqueo, tramo }) => {
                  const columnas = columnasDe(escala, tramo);
                  if (!columnas) return null;
                  return (
                    <div
                      key={`bloqueo-${bloqueo.id}`}
                      role="note"
                      aria-label={`Bloqueo de ${fila.puesto.codigo}: ${bloqueo.motivo}`}
                      className="z-[2] mx-0.5 my-2 flex min-w-0 flex-col justify-center rounded-[10px] border border-turno-bloqueo-borde bg-turno-bloqueo px-2.5 text-turno-bloqueo-texto"
                      style={{
                        gridRow: renglon,
                        gridColumn: `${columnas.desde + 2} / ${columnas.hasta + 2}`,
                      }}
                    >
                      <span className="truncate text-[13px] font-bold">{bloqueo.motivo}</span>
                      <span className="truncate text-[12.5px]">
                        {bloqueo.puestoId === null ? 'Todo el taller' : 'Puesto no disponible'}
                      </span>
                    </div>
                  );
                })}

                {fila.turnos.map((turno) => {
                  const columnas = columnasDe(escala, tramoDeInstantes(turno.inicio, turno.fin, dia));
                  if (!columnas) return null;
                  const delAsistente = turno.origen === 'AGENTE_IA';
                  const nombre = `${turno.vehiculo.patente} · ${turno.vehiculo.marca} ${turno.vehiculo.modelo}`;
                  return (
                    <button
                      key={turno.id}
                      type="button"
                      aria-label={`${nombre}, ${ETIQUETA_ESTADO_TURNO[turno.estado]}, ${hora(turno.inicio)} a ${hora(turno.fin)}`}
                      aria-pressed={turno.id === turnoAbiertoId}
                      title={nombre}
                      onClick={() => onElegirTurno(turno)}
                      className={cn(
                        'z-[4] mx-0.5 my-2 flex min-w-0 flex-col justify-center rounded-[10px] px-2.5 text-left transition-shadow duration-150 hover:shadow-elevada',
                        coloresDelEstadoDeTurno(turno.estado),
                        turno.id === turnoAbiertoId && 'ring-2 ring-brand ring-offset-1',
                      )}
                      style={{
                        gridRow: renglon,
                        gridColumn: `${columnas.desde + 2} / ${columnas.hasta + 2}`,
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-1 text-[13px] font-bold">
                        {delAsistente && <Sparkles className="size-3.5 shrink-0" aria-hidden="true" />}
                        <span className="truncate">{nombre}</span>
                      </span>
                      <span className="truncate text-[12.5px] opacity-90">
                        {turno.estado === 'EXPIRADO'
                          ? 'Venció sin confirmar'
                          : (turno.motivo ?? 'Sin motivo')}
                      </span>
                    </button>
                  );
                })}
              </Fragment>
            );
          })}

          {noHabiles.map((tramo) => {
            const columnas = columnasDe(escala, tramo);
            if (!columnas) return null;
            return (
              <div
                key={tramo.desdeMin}
                aria-hidden="true"
                className="franja-no-habil pointer-events-none z-[1]"
                style={{
                  gridRow: `2 / span ${filas.length}`,
                  gridColumn: `${columnas.desde + 2} / ${columnas.hasta + 2}`,
                }}
              />
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line-soft px-5 py-3 text-[12.5px] text-ink-2">
        {LEYENDA.map((estado) => (
          <span key={estado} className="inline-flex items-center gap-1.5">
            <span
              className={cn('size-4 rounded-[5px]', coloresDelEstadoDeTurno(estado))}
              aria-hidden="true"
            />
            {ETIQUETA_ESTADO_TURNO[estado]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span
            className="size-4 rounded-[5px] border border-turno-bloqueo-borde bg-turno-bloqueo"
            aria-hidden="true"
          />
          Bloqueo
        </span>
        {noHabiles.length > 0 && (
          <span className="ml-auto">
            Franja rayada: fuera del horario hábil
            {cortes.length > 0 && ` (${describirTramos(cortes)})`}
          </span>
        )}
      </div>
    </section>
  );
}
