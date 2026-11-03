import { Car, Search } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteInput } from '@/components/PatenteInput';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useVehiculosDeCliente } from '@/features/clientes/api';
import { useBuscarVehiculoPorPatente } from '@/features/vehiculos/api';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { HistorialDeVehiculo } from '../components/HistorialDeVehiculo';

/**
 * `/taller/vehiculos/:id/historial` y `/cliente/vehiculos/:id/historial` (M6-P6). El cliente suma el selector de
 * patente cuando tiene más de un vehículo.
 */
export function PaginaHistorialVehiculo() {
  const { id } = useParams();
  const navigate = useNavigate();
  const yo = useUsuarioActual();
  const vehiculoId = Number(id);
  const vehiculos = useVehiculosDeCliente(yo.rol === 'CLIENTE' ? yo.clienteId : null);

  return (
    <HistorialDeVehiculo
      vehiculoId={vehiculoId}
      selector={
        vehiculos.data
          ? {
              vehiculos: vehiculos.data.map(({ id: otro, patente }) => ({ id: otro, patente })),
              onElegir: (otro) => navigate(`/cliente/vehiculos/${otro}/historial`),
            }
          : undefined
      }
    />
  );
}

/** `/cliente/historial` (menú y barra inferior): el historial de su primer vehículo, con selector si tiene varios. */
export function PaginaHistorialCliente() {
  const yo = useUsuarioActual();
  const vehiculos = useVehiculosDeCliente(yo.clienteId);
  const [parametros, setParametros] = useSearchParams();

  if (vehiculos.isPending) {
    return (
      <EstadoCargando etiqueta="Cargando tus vehículos">
        <Skeleton className="h-[78px] rounded-panel" />
        <Skeleton className="mt-4 h-[320px] rounded-panel" />
      </EstadoCargando>
    );
  }
  if (vehiculos.isError) {
    const error = vehiculos.error;
    return (
      <EstadoError
        titulo="No pudimos cargar tus vehículos"
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => vehiculos.refetch()}
      />
    );
  }
  if (vehiculos.data.length === 0) {
    return (
      <EstadoVacio
        icono={Car}
        titulo="Todavía no tenés vehículos"
        texto="Agregá tu auto para ver su historial clínico."
        acciones={
          <Button asChild>
            <Link to="/cliente/vehiculos">Ir a mis vehículos</Link>
          </Button>
        }
      />
    );
  }

  const pedido = Number(parametros.get('v'));
  const elegido = vehiculos.data.find((vehiculo) => vehiculo.id === pedido) ?? vehiculos.data[0];
  if (!elegido) return null;

  return (
    <HistorialDeVehiculo
      vehiculoId={elegido.id}
      selector={{
        vehiculos: vehiculos.data.map(({ id, patente }) => ({ id, patente })),
        onElegir: (id) => setParametros({ v: String(id) }, { replace: true }),
      }}
    />
  );
}

/** `/taller/historial`: se elige el vehículo por patente y se va a su historial. */
export function PaginaHistorialTaller() {
  const navigate = useNavigate();
  const buscar = useBuscarVehiculoPorPatente();
  const [patente, setPatente] = useState('');

  const alBuscar = (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!patente) return;
    buscar.mutate(patente, {
      onSuccess: (vehiculo) => navigate(`/taller/vehiculos/${vehiculo.id}/historial`),
      onError: (error) =>
        toast.error(
          error instanceof ErrorApi && error.status === 404
            ? `No encontramos ningún vehículo con la patente ${patente}.`
            : 'No se pudo buscar la patente. Reintentá en unos segundos.',
        ),
    });
  };

  return (
    <EstadoVacio
      icono={Search}
      titulo="Buscá un vehículo por su patente"
      texto="El historial clínico se consulta por vehículo: ingresá la patente para ver sus servicios, fotos, garantías y próximos servicios."
      acciones={
        <form onSubmit={alBuscar} className="flex w-full max-w-[360px] gap-2.5">
          <PatenteInput
            value={patente}
            onChange={setPatente}
            placeholder="Patente"
            aria-label="Patente del vehículo"
            disabled={buscar.isPending}
            className="h-11"
          />
          <Button type="submit" disabled={!patente || buscar.isPending}>
            Ver historial
          </Button>
        </form>
      }
    />
  );
}
