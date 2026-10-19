import type { BloqueoDTO, PuestoDTO } from '@taller/shared';
import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatearTramoDeBloqueo } from '@/lib/fechas';
import { FormularioBloqueo } from './FormularioBloqueo';
import { TarjetaConfig } from './TarjetaConfig';

interface TarjetaBloqueosProps {
  bloqueos: BloqueoDTO[];
  puestos: PuestoDTO[];
  onQuitar: (bloqueo: BloqueoDTO) => void;
}

/** "Bloqueos" (app/config.png y config-bloqueo.png): feriados, mantenimiento o ausencias. */
export function TarjetaBloqueos({ bloqueos, puestos, onQuitar }: TarjetaBloqueosProps) {
  const [creando, setCreando] = useState(false);
  const alcanceDe = (bloqueo: BloqueoDTO) =>
    bloqueo.puestoId === null
      ? 'Todos'
      : (puestos.find((puesto) => puesto.id === bloqueo.puestoId)?.codigo ?? `Puesto ${bloqueo.puestoId}`);

  return (
    <TarjetaConfig
      titulo="Bloqueos"
      subtitulo="Feriados, mantenimiento o ausencias."
      accion={
        <Button
          variant="outline"
          size="sm"
          className="max-lg:h-11"
          onClick={() => setCreando(true)}
          disabled={creando}
        >
          <Plus aria-hidden="true" />
          Bloqueo
        </Button>
      }
    >
      {bloqueos.length === 0 ? (
        <p className="text-[13.5px] text-ink-2">No hay bloqueos cargados.</p>
      ) : (
        <ul>
          {bloqueos.map((bloqueo) => {
            const tramo = formatearTramoDeBloqueo(bloqueo.inicio, bloqueo.fin);
            return (
              <li
                key={bloqueo.id}
                className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 border-b border-line-soft py-2.5 last:border-b-0 sm:grid-cols-[180px_70px_1fr_auto]"
              >
                <span className="font-mono text-[12.5px] text-ink">{tramo}</span>
                <span className="col-start-1 text-[14px] font-bold text-ink sm:col-start-auto">
                  {alcanceDe(bloqueo)}
                </span>
                <span className="col-start-1 text-[13.5px] text-ink-2 sm:col-start-auto">
                  {bloqueo.motivo}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  className="col-start-2 row-span-3 row-start-1 sm:col-start-auto sm:row-span-1 sm:row-start-auto"
                  onClick={() => onQuitar(bloqueo)}
                  aria-label={`Quitar el bloqueo de ${tramo}`}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {creando && <FormularioBloqueo puestos={puestos} onCerrar={() => setCreando(false)} />}
    </TarjetaConfig>
  );
}
