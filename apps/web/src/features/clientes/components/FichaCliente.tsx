import type { ClienteDTO, VehiculoDTO } from '@taller/shared';
import { KeyRound, Pencil, Plus, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DialogoVehiculo } from '@/features/vehiculos/components/DialogoVehiculo';
import { useVehiculosDeCliente } from '../api';
import { nombreCompleto } from './DialogoCliente';

const iniciales = (cliente: ClienteDTO) =>
  (cliente.apellido
    ? `${cliente.nombre[0]}${cliente.apellido[0]}`
    : cliente.nombre.slice(0, 2)
  ).toUpperCase();

/** Tarjeta de vehículo mínima: la ficha técnica completa (VIN/motor/km/trazabilidad) vive en M3-P5. */
function TarjetaVehiculo({ vehiculo }: { vehiculo: VehiculoDTO }) {
  return (
    <Link
      to={`/taller/vehiculos/${vehiculo.id}`}
      className="block rounded-control border border-line bg-surface p-3.5 transition-colors hover:bg-surface-2"
    >
      <p className="font-display text-[15px] font-semibold text-ink">
        {vehiculo.marca} {vehiculo.modelo} {vehiculo.anio}
      </p>
      <PatenteBadge patente={vehiculo.patente} className="mt-1.5" />
    </Link>
  );
}

function CargandoVehiculos() {
  return (
    <EstadoCargando etiqueta="Cargando los vehículos">
      <div className="grid gap-3 sm:grid-cols-2">
        <Skeleton className="h-[74px]" />
        <Skeleton className="h-[74px]" />
      </div>
    </EstadoCargando>
  );
}

interface FichaClienteProps {
  cliente: ClienteDTO;
  puedeEditar: boolean;
  onEditar: () => void;
  onHabilitarAccesoWeb: () => void;
}

/** Panel derecho de /taller/clientes/:id (app/clientes.png): datos del cliente y sus vehículos. */
export function FichaCliente({ cliente, puedeEditar, onEditar, onHabilitarAccesoWeb }: FichaClienteProps) {
  const vehiculos = useVehiculosDeCliente(cliente.id);
  const [agregandoVehiculo, setAgregandoVehiculo] = useState(false);

  return (
    <section
      aria-label={`Ficha de ${nombreCompleto(cliente)}`}
      className="flex h-full flex-col gap-4 overflow-y-auto"
    >
      <div className="rounded-card border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span
              className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-[16px] font-bold text-white"
              aria-hidden="true"
            >
              {iniciales(cliente)}
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">{nombreCompleto(cliente)}</h2>
              <p className="mt-1 text-[13.5px] text-ink-2">
                {cliente.tipoDocumento} {cliente.nroDocumento}
                {cliente.email && ` · ${cliente.email}`}
                {` · ${cliente.telefono}`}
              </p>
            </div>
          </div>
          {puedeEditar && (
            <div className="flex gap-2">
              {cliente.usuarioId === null ? (
                <Button variant="outline" size="sm" onClick={onHabilitarAccesoWeb}>
                  <KeyRound aria-hidden="true" />
                  Habilitar acceso web
                </Button>
              ) : (
                <span className="inline-flex h-9 items-center rounded-full bg-cuenta-activa px-3 text-[12.5px] font-semibold text-cuenta-activa-texto">
                  Cuenta web activa
                </span>
              )}
              <Button variant="outline" size="sm" onClick={onEditar}>
                <Pencil aria-hidden="true" />
                Editar datos
              </Button>
            </div>
          )}
        </div>
      </div>

      <div>
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <h3 className="font-display text-[15px] font-semibold text-ink">
            Vehículos con titularidad vigente
            {vehiculos.data &&
              ` · ${vehiculos.data.length} vehículo${vehiculos.data.length === 1 ? '' : 's'}`}
          </h3>
          {puedeEditar && (
            <Button variant="outline" size="sm" onClick={() => setAgregandoVehiculo(true)}>
              <Plus className="size-4" aria-hidden="true" />
              Agregar vehículo
            </Button>
          )}
        </div>
        {vehiculos.isPending && <CargandoVehiculos />}
        {vehiculos.isError && (
          <p className="text-[13.5px] text-ink-2">No pudimos cargar los vehículos de este cliente.</p>
        )}
        {vehiculos.data && vehiculos.data.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-control border border-dashed border-line-input bg-surface px-4 py-8 text-center">
            <UsersRound className="size-6 text-ink-3" aria-hidden="true" />
            <p className="text-[13.5px] text-ink-2">Todavía no tiene vehículos con titularidad vigente.</p>
          </div>
        )}
        {vehiculos.data && vehiculos.data.length > 0 && (
          <div className="grid gap-3 sm:grid-cols-2">
            {vehiculos.data.map((vehiculo) => (
              <TarjetaVehiculo key={vehiculo.id} vehiculo={vehiculo} />
            ))}
          </div>
        )}
      </div>

      <DialogoVehiculo
        abierto={agregandoVehiculo}
        vehiculo={null}
        clienteId={cliente.id}
        onCerrar={() => setAgregandoVehiculo(false)}
        onCreado={() => setAgregandoVehiculo(false)}
      />
    </section>
  );
}
