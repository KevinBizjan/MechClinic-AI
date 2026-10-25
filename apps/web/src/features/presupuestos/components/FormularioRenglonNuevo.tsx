import type { Criticidad } from '@taller/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useSubsistemas } from '@/features/agenda/api';
import { mensajeDeError } from '@/lib/formularios';
import { useCrearRenglon } from '../api';
import { SelectorCriticidad } from './SelectorCriticidad';

/** "Agregar renglón" (app/presupuesto-borrador.png): descripción, subsistema y la criticidad, obligatoria. */
export function FormularioRenglonNuevo({ presupuestoId }: { presupuestoId: number }) {
  const [abierto, setAbierto] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  const [subsistemaId, setSubsistemaId] = useState<number | null>(null);
  const [criticidad, setCriticidad] = useState<Criticidad | null>(null);
  const subsistemas = useSubsistemas();
  const crearRenglon = useCrearRenglon(presupuestoId);

  const cerrar = () => {
    setAbierto(false);
    setDescripcion('');
    setSubsistemaId(null);
    setCriticidad(null);
  };

  const valido = descripcion.trim().length > 0 && subsistemaId !== null && criticidad !== null;

  const agregar = () => {
    if (!valido || subsistemaId === null || criticidad === null) return;
    crearRenglon.mutate(
      { descripcion: descripcion.trim(), subsistemaId, criticidad },
      { onSuccess: cerrar, onError: (error) => toast.error(mensajeDeError(error)) },
    );
  };

  if (!abierto) {
    return (
      <Button type="button" variant="outline" onClick={() => setAbierto(true)}>
        <Plus className="size-4" aria-hidden="true" />
        Agregar renglón
      </Button>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <Textarea
        value={descripcion}
        onChange={(evento) => setDescripcion(evento.target.value)}
        placeholder="Descripción del trabajo (p. ej. Cambio de pastillas y discos de freno delanteros)"
        aria-label="Descripción del renglón"
        className="min-h-20"
      />
      <Select
        value={subsistemaId === null ? '' : String(subsistemaId)}
        onValueChange={(valor) => setSubsistemaId(Number(valor))}
        disabled={!subsistemas.data}
      >
        <SelectTrigger aria-label="Subsistema">
          <SelectValue placeholder={subsistemas.isError ? 'No se pudo cargar' : 'Elegí el subsistema'} />
        </SelectTrigger>
        <SelectContent>
          {subsistemas.data?.map((subsistema) => (
            <SelectItem key={subsistema.id} value={String(subsistema.id)}>
              {subsistema.nombre}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <div>
        <p className="mb-1.5 text-[11px] font-semibold tracking-[.07em] text-ink-2 uppercase">Criticidad</p>
        <SelectorCriticidad value={criticidad} onChange={setCriticidad} />
      </div>
      <div className="mt-1 flex justify-end gap-2.5">
        <Button type="button" variant="outline" onClick={cerrar} disabled={crearRenglon.isPending}>
          Cancelar
        </Button>
        <Button type="button" disabled={!valido || crearRenglon.isPending} onClick={agregar}>
          Agregar renglón
        </Button>
      </div>
    </div>
  );
}
