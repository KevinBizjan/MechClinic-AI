import { Search } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { PatenteInput } from '@/components/PatenteInput';
import { ErrorApi } from '@/lib/http';
import { useBuscarVehiculoPorPatente } from '../api';

/**
 * Buscador global por patente del header de /taller (M3-P5, MarcoApp.tsx): sólo ADMIN y MECANICO. El espacio
 * ya estaba reservado desde M2-P4.
 */
export function BuscadorPatenteHeader() {
  const [valor, setValor] = useState('');
  const navigate = useNavigate();
  const buscar = useBuscarVehiculoPorPatente();

  const onSubmit = (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!valor) return;
    buscar.mutate(valor, {
      onSuccess: (vehiculo) => {
        setValor('');
        navigate(`/taller/vehiculos/${vehiculo.id}`);
      },
      onError: (error) => {
        toast.error(
          error instanceof ErrorApi && error.status === 404
            ? `No encontramos ningún vehículo con la patente ${valor}.`
            : 'No se pudo buscar la patente. Reintentá en unos segundos.',
        );
      },
    });
  };

  return (
    <search className="hidden w-[200px] lg:block">
      <form onSubmit={onSubmit} className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <PatenteInput
          value={valor}
          onChange={setValor}
          placeholder="Buscar patente"
          aria-label="Buscar vehículo por patente"
          disabled={buscar.isPending}
          className="h-10 pl-9 text-[13px]"
        />
      </form>
    </search>
  );
}
