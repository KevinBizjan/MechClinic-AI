import { CalendarDays, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatearDiaDeLaSemana } from '@/lib/fechas';
import { cn } from '@/lib/utils';
import { type CapacidadDelDia, describirTramos, formatearHoras, type Tramo } from '../grilla';

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1);

interface BarraDelDiaProps {
  dia: string;
  hoy: string;
  /** Los atajos: hoy y los próximos días abiertos. */
  atajos: string[];
  capacidad: CapacidadDelDia;
  habiles: Tramo[];
  movil: boolean;
  puedeCrear: boolean;
  onElegirDia: (dia: string) => void;
  onNuevoTurno: () => void;
}

/**
 * Cabecera de app/agenda.png: control segmentado de días, selector de fecha, capacidad usada del día y "Nuevo turno".
 * En móvil (movil/m-agenda.png) el selector de fecha se reduce a un ícono, la capacidad es una tarjeta y "Nuevo
 * turno" es el botón flotante de la página.
 */
export function BarraDelDia({
  dia,
  hoy,
  atajos,
  capacidad,
  habiles,
  movil,
  puedeCrear,
  onElegirDia,
  onNuevoTurno,
}: BarraDelDiaProps) {
  // Un día elegido con el selector de fecha, fuera de los atajos, se suma como una opción más.
  const opciones = atajos.includes(dia) ? atajos : [...atajos, dia];
  const porcentaje =
    capacidad.totalMin > 0 ? Math.min(100, Math.round((capacidad.usadoMin / capacidad.totalMin) * 100)) : 0;
  const elegirFecha = (valor: string) => valor && onElegirDia(valor);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="flex min-w-0 max-w-full items-center gap-2.5">
        <fieldset className="flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-control border-0 bg-segmentado p-1">
          <legend className="sr-only">Día de la agenda</legend>
          {opciones.map((opcion) => {
            const activa = opcion === dia;
            const etiqueta =
              opcion === hoy
                ? `Hoy · ${formatearDiaDeLaSemana(opcion)}`
                : mayuscula(formatearDiaDeLaSemana(opcion));
            return (
              <button
                key={opcion}
                type="button"
                aria-pressed={activa}
                onClick={() => onElegirDia(opcion)}
                className={cn(
                  'h-11 shrink-0 rounded-compacto px-3.5 text-[13.5px] font-semibold whitespace-nowrap transition-colors duration-150 lg:h-9',
                  activa ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink',
                )}
              >
                {etiqueta}
              </button>
            );
          })}
        </fieldset>
        {movil ? (
          // El campo de fecha va encima del ícono, transparente: tocarlo abre el calendario del teléfono.
          <label className="relative grid size-11 shrink-0 place-items-center rounded-control border border-line-input bg-surface text-ink">
            <CalendarDays className="size-5" aria-hidden="true" />
            <input
              type="date"
              aria-label="Elegir otra fecha"
              value={dia}
              onChange={(evento) => elegirFecha(evento.target.value)}
              className="absolute -inset-px size-[calc(100%+2px)] cursor-pointer opacity-0"
            />
          </label>
        ) : (
          <input
            type="date"
            aria-label="Elegir otra fecha"
            value={dia}
            onChange={(evento) => elegirFecha(evento.target.value)}
            className="h-9 w-[142px] shrink-0 rounded-control border border-line-input bg-surface px-3 text-[13.5px] text-ink"
          />
        )}
      </div>

      {/* Hasta `xl` la capacidad baja a su propia línea: junto a "Nuevo turno" no entra en una tablet. */}
      <div className="order-last w-full rounded-card border border-line bg-surface p-4 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0 xl:order-none xl:ml-auto xl:w-[300px]">
        <div className="flex items-baseline justify-between gap-3 whitespace-nowrap">
          <span className="text-[13px] text-ink-2">
            {movil ? 'Capacidad usada' : 'Capacidad usada del día'}
          </span>
          <span className="font-mono text-[13px] font-semibold text-ink">
            {formatearHoras(capacidad.usadoMin)} / {formatearHoras(capacidad.totalMin)} h
          </span>
        </div>
        <div
          role="progressbar"
          aria-label="Capacidad usada del día"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={porcentaje}
          className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-segmentado"
        >
          <div className="h-full rounded-full bg-brand" style={{ width: `${porcentaje}%` }} />
        </div>
        {movil && (
          <p className="mt-2 text-[12.5px] text-ink-2">
            {habiles.length > 0
              ? `Horario hábil de ${describirTramos(habiles).replaceAll(' y ', ' y de ')}.`
              : 'El taller no atiende este día.'}
          </p>
        )}
      </div>

      {puedeCrear && !movil && (
        <Button className="ml-auto xl:ml-0" onClick={onNuevoTurno}>
          <Plus aria-hidden="true" />
          Nuevo turno
        </Button>
      )}
    </div>
  );
}
