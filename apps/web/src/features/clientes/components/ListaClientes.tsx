import type { ClienteDTO } from '@taller/shared';
import { Plus, Search } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { nombreCompleto } from './DialogoCliente';

const iniciales = (cliente: ClienteDTO) =>
  (cliente.apellido
    ? `${cliente.nombre[0]}${cliente.apellido[0]}`
    : cliente.nombre.slice(0, 2)
  ).toUpperCase();

interface ListaClientesProps {
  clientes: ClienteDTO[];
  seleccionadoId: number | null;
  busqueda: string;
  onBuscar: (valor: string) => void;
  total: number;
  puedeCrear: boolean;
  onNuevo: () => void;
}

/**
 * Panel izquierdo de /taller/clientes (app/clientes.png). Las patentes de cada cliente, que la imagen muestra
 * en esta lista, se ven en su ficha (M3-P5 trae `PatenteBadge` y el detalle de cada vehículo); acá, para no
 * traer N+1 consultas por fila, la lista muestra el documento.
 */
export function ListaClientes({
  clientes,
  seleccionadoId,
  busqueda,
  onBuscar,
  total,
  puedeCrear,
  onNuevo,
}: ListaClientesProps) {
  // V-4: "Nuevo" sólo aparece cuando la búsqueda no encontró a nadie; de lo contrario hay que buscar primero.
  const mostrarNuevo = puedeCrear && busqueda.trim() !== '' && total === 0;

  return (
    <div className="flex h-full flex-col gap-3 rounded-card border border-line bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-ink">Clientes · {total}</h2>
        {puedeCrear && (
          <Button size="sm" onClick={onNuevo}>
            <Plus className="size-4" aria-hidden="true" />
            Nuevo
          </Button>
        )}
      </div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <Input
          value={busqueda}
          onChange={(evento) => onBuscar(evento.target.value)}
          placeholder="Nombre o documento"
          aria-label="Buscar por nombre o documento"
          className="h-11 pl-10"
        />
      </div>
      {clientes.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-2 py-8 text-center">
          <p className="text-[13.5px] text-ink-2">Ningún cliente coincide con «{busqueda}».</p>
          {mostrarNuevo && (
            <Button size="sm" onClick={onNuevo}>
              <Plus className="size-4" aria-hidden="true" />
              Nuevo cliente
            </Button>
          )}
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto">
          {clientes.map((cliente) => (
            <li key={cliente.id}>
              <Link
                to={`/taller/clientes/${cliente.id}`}
                className={cn(
                  'flex min-h-[64px] items-center gap-3 rounded-control px-2.5 py-2 transition-colors',
                  cliente.id === seleccionadoId ? 'bg-brand-soft' : 'hover:bg-surface-2',
                )}
              >
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-segmentado text-[13px] font-bold text-ink-2"
                  aria-hidden="true"
                >
                  {iniciales(cliente)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{nombreCompleto(cliente)}</span>
                  <span className="block truncate text-[13px] text-ink-2">
                    {cliente.tipoDocumento} {cliente.nroDocumento}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
