import { Car, ChevronRight, Plus, User } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useVehiculosDeCliente } from '@/features/clientes/api';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { DialogoVehiculo } from '../components/DialogoVehiculo';

function CargandoVehiculos() {
  return (
    <EstadoCargando etiqueta="Cargando tus vehículos">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-[108px] rounded-card" />
        <Skeleton className="h-[108px] rounded-card" />
      </div>
    </EstadoCargando>
  );
}

/** /cliente/vehiculos (movil/m-vehiculos.png, M3-P6): mobile-first, es el inicio del cliente en el celular. */
export function PaginaMisVehiculos() {
  const yo = useUsuarioActual();
  // null sólo si se violara S7 (docs/03 §5.2): useVehiculosDeCliente deja la carga pendiente, sin crashear.
  const vehiculos = useVehiculosDeCliente(yo.clienteId);
  const [agregando, setAgregando] = useState(false);

  if (vehiculos.isPending) return <CargandoVehiculos />;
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

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-3">
      {vehiculos.data.length === 0 ? (
        <EstadoVacio
          icono={Car}
          titulo="Todavía no tenés vehículos"
          texto="Agregá tu auto para pedir turnos y ver su historial clínico."
          acciones={<Button onClick={() => setAgregando(true)}>Agregar vehículo</Button>}
        />
      ) : (
        vehiculos.data.map((vehiculo) => (
          <Link
            key={vehiculo.id}
            to={`/cliente/vehiculos/${vehiculo.id}`}
            className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:bg-surface-2"
          >
            <span
              className="grid size-12 shrink-0 place-items-center rounded-control bg-ink text-white"
              aria-hidden="true"
            >
              <Car className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[15px] font-semibold text-ink">
                {vehiculo.marca} {vehiculo.modelo} {vehiculo.anio}
              </p>
              <PatenteBadge patente={vehiculo.patente} className="mt-1.5" />
            </div>
            <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
          </Link>
        ))
      )}

      {vehiculos.data.length > 0 && (
        <button
          type="button"
          onClick={() => setAgregando(true)}
          aria-label="Agregar otro vehículo"
          className="flex items-center gap-3 rounded-card border-[1.5px] border-dashed border-line-input bg-surface p-4 text-left transition-colors hover:bg-surface-2"
        >
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-line-input text-ink-2"
            aria-hidden="true"
          >
            <Plus className="size-5" />
          </span>
          <div>
            <p className="font-semibold text-ink">Agregar otro vehículo</p>
            <p className="text-[12.5px] text-ink-2">
              Si la patente ya figura a nombre de otra persona, te vamos a pedir que te acerques al taller.
            </p>
          </div>
        </button>
      )}

      <Link
        to="/cliente/cuenta"
        aria-label="Mi cuenta"
        className="flex items-center gap-3 rounded-card border border-line bg-surface p-4 shadow-card transition-colors hover:bg-surface-2"
      >
        <span
          className="grid size-10 shrink-0 place-items-center rounded-control bg-surface-2 text-ink-2"
          aria-hidden="true"
        >
          <User className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Mi cuenta</p>
          <p className="text-[12.5px] text-ink-2">Datos y contraseña</p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-ink-3" aria-hidden="true" />
      </Link>

      <DialogoVehiculo
        abierto={agregando}
        vehiculo={null}
        onCerrar={() => setAgregando(false)}
        onCreado={() => setAgregando(false)}
      />
    </div>
  );
}
