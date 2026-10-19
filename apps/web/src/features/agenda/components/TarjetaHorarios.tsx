import type { HorarioHabilDTO } from '@taller/shared';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { DIAS_SEMANA } from '../constantes';
import { TarjetaConfig } from './TarjetaConfig';

interface TarjetaHorariosProps {
  horarios: HorarioHabilDTO[];
  /** Día (1 a 7) cuyo cambio está en curso. */
  cambiandoDia: number | null;
  onAbrirDia: (dia: number) => void;
  onCerrarDia: (dia: number, franjas: HorarioHabilDTO[]) => void;
  onAgregarFranja: (dia: number) => void;
  onQuitarFranja: (franja: HorarioHabilDTO) => void;
}

/** "Horarios hábiles" (app/config.png): hora local del taller; cada día admite varias franjas (turno cortado). */
export function TarjetaHorarios({
  horarios,
  cambiandoDia,
  onAbrirDia,
  onCerrarDia,
  onAgregarFranja,
  onQuitarFranja,
}: TarjetaHorariosProps) {
  return (
    <TarjetaConfig
      titulo="Horarios hábiles"
      subtitulo="Hora local del taller. Cada día admite varias franjas."
    >
      <ul className="flex flex-col gap-1">
        {DIAS_SEMANA.map(({ dia, nombre }) => {
          const franjas = horarios.filter((franja) => franja.diaSemana === dia);
          const abierto = franjas.length > 0;
          return (
            <li key={dia} className="flex min-h-12 flex-wrap items-center gap-x-2 gap-y-1.5 py-1">
              <Switch
                checked={abierto}
                disabled={cambiandoDia === dia}
                onCheckedChange={(abrir) => (abrir ? onAbrirDia(dia) : onCerrarDia(dia, franjas))}
                aria-label={`${nombre} abierto`}
              />
              <span className="w-[66px] text-[14.5px] font-semibold text-ink">{nombre}</span>
              {abierto ? (
                <>
                  <ul
                    className="flex flex-wrap items-center gap-2"
                    aria-label={`Franjas del ${nombre.toLowerCase()}`}
                  >
                    {franjas.map((franja) => (
                      <li
                        key={franja.id}
                        className="flex h-9 items-center gap-0.5 rounded-compacto bg-surface-2 pr-0.5 pl-2.5 font-mono text-[12.5px] text-ink"
                      >
                        {franja.horaDesde} a {franja.horaHasta}
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          className="relative size-6 after:absolute after:-inset-2.5"
                          onClick={() => onQuitarFranja(franja)}
                          aria-label={`Quitar la franja de ${franja.horaDesde} a ${franja.horaHasta} del ${nombre.toLowerCase()}`}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1 px-1.5 text-[12.5px] text-brand max-lg:h-11"
                    onClick={() => onAgregarFranja(dia)}
                    aria-label={`Agregar una franja al ${nombre.toLowerCase()}`}
                  >
                    <Plus aria-hidden="true" />
                    Franja
                  </Button>
                </>
              ) : (
                <span className="text-[13.5px] text-ink-2">Cerrado</span>
              )}
            </li>
          );
        })}
      </ul>
    </TarjetaConfig>
  );
}
