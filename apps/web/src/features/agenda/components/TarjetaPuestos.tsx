import type { PuestoDTO, TipoPuesto } from '@taller/shared';
import { Pencil, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';
import { TarjetaConfig } from './TarjetaConfig';

export const ETIQUETA_TIPO_PUESTO: Record<TipoPuesto, string> = {
  ELEVADOR: 'Elevador',
  BOX: 'Box',
  FOSA: 'Fosa',
};

interface TarjetaPuestosProps {
  puestos: PuestoDTO[];
  onNuevo: () => void;
  onEditar: (puesto: PuestoDTO) => void;
  /** El padre confirma al desactivar (un puesto inactivo deja de ofrecer turnos) y activa directo. */
  onCambiarActivo: (puesto: PuestoDTO, activo: boolean) => void;
  /** Id del puesto cuyo cambio de estado está en curso. */
  cambiandoId: number | null;
}

/** "Puestos de trabajo" (app/config.png): los puestos no se borran, se desactivan. */
export function TarjetaPuestos({
  puestos,
  onNuevo,
  onEditar,
  onCambiarActivo,
  cambiandoId,
}: TarjetaPuestosProps) {
  return (
    <TarjetaConfig
      titulo="Puestos de trabajo"
      accion={
        <Button variant="outline" size="sm" className="max-lg:h-11" onClick={onNuevo}>
          <Plus aria-hidden="true" />
          Puesto
        </Button>
      }
    >
      <div className="relative overflow-x-auto">
        <table className="w-full text-left">
          <thead>
            <tr className="text-[11px] font-bold tracking-[.08em] text-ink-2 uppercase">
              <th scope="col" className="pb-2 font-bold">
                Código
              </th>
              <th scope="col" className="pb-2 font-bold">
                Puesto
              </th>
              <th scope="col" className="hidden pb-2 font-bold sm:table-cell">
                Orden
              </th>
              <th scope="col" className="pb-2 font-bold">
                Activo
              </th>
              <th scope="col" className="pb-2">
                <span className="sr-only">Editar</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {puestos.map((puesto) => (
              <tr key={puesto.id} className="border-t border-line-soft">
                <th scope="row" className="py-2 pr-3 font-mono text-[14px] font-semibold text-ink">
                  {puesto.codigo}
                </th>
                <td className="py-2 pr-3">
                  <span className={cn('block text-[14.5px] text-ink', !puesto.activo && 'text-ink-2')}>
                    {puesto.nombre}
                  </span>
                  <span className="block text-[12px] text-ink-2">{ETIQUETA_TIPO_PUESTO[puesto.tipo]}</span>
                </td>
                <td className="hidden py-2 pr-3 text-[14px] text-ink-2 sm:table-cell">{puesto.orden}</td>
                <td className="py-2 pr-3">
                  <span className="flex items-center gap-2.5">
                    <Switch
                      checked={puesto.activo}
                      disabled={cambiandoId === puesto.id}
                      onCheckedChange={(activo) => onCambiarActivo(puesto, activo)}
                      aria-label={`Puesto ${puesto.codigo} activo`}
                    />
                    <span className="text-[13.5px] text-ink-2">{puesto.activo ? 'Activo' : 'Inactivo'}</span>
                  </span>
                </td>
                <td className="py-1.5 text-right">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => onEditar(puesto)}
                    aria-label={`Editar el puesto ${puesto.codigo}`}
                  >
                    <Pencil aria-hidden="true" />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 border-t border-line-soft pt-3 text-[13px] text-ink-2">
        Los puestos no se borran: se desactivan y dejan de ofrecer turnos.
      </p>
    </TarjetaConfig>
  );
}
