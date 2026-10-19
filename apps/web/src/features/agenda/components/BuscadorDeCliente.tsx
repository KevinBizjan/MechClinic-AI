import type { ClienteDTO } from '@taller/shared';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useClientes } from '@/features/clientes/api';
import { nombreCompleto } from '@/features/clientes/components/DialogoCliente';
import { useValorDiferido } from '@/lib/use-valor-diferido';

export type ClienteElegido = Pick<ClienteDTO, 'id' | 'nombre' | 'apellido'>;

interface BuscadorDeClienteProps {
  elegido: ClienteElegido | null;
  onElegir: (cliente: ClienteElegido | null) => void;
}

/** Busca un cliente por nombre, documento o email y lo elige; elegido, queda a la vista con "Cambiar". */
export function BuscadorDeCliente({ elegido, onElegir }: BuscadorDeClienteProps) {
  const [texto, setTexto] = useState('');
  const busqueda = useValorDiferido(texto.trim());
  const clientes = useClientes({ q: busqueda, page: 1 }, { habilitada: busqueda !== '' && elegido === null });

  if (elegido) {
    return (
      <div className="flex min-h-12 items-center justify-between gap-3 rounded-control border border-line-input bg-surface-2 px-4">
        <span className="min-w-0 truncate font-semibold text-ink">{nombreCompleto(elegido)}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => onElegir(null)}>
          Cambiar
        </Button>
      </div>
    );
  }

  const resultados = busqueda === '' ? [] : (clientes.data?.data ?? []);
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <Input
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          placeholder="Nombre, documento o email"
          aria-label="Buscar cliente"
          className="pl-10"
        />
      </div>
      {busqueda === '' ? (
        <p className="text-[13px] text-ink-2">Escribí para buscar al cliente del turno.</p>
      ) : clientes.isPending || busqueda !== texto.trim() ? (
        <Skeleton className="h-12" />
      ) : clientes.isError ? (
        <p className="text-[13px] text-ink-2">No pudimos buscar clientes. Reintentá en unos segundos.</p>
      ) : resultados.length === 0 ? (
        <p className="text-[13px] text-ink-2">Ningún cliente coincide con «{busqueda}».</p>
      ) : (
        <ul
          aria-label="Clientes encontrados"
          className="max-h-[200px] overflow-y-auto rounded-control border border-line"
        >
          {resultados.map((cliente) => (
            <li key={cliente.id} className="border-b border-line-soft last:border-b-0">
              <button
                type="button"
                onClick={() => onElegir(cliente)}
                className="flex min-h-11 w-full flex-col justify-center px-4 py-1.5 text-left hover:bg-surface-2"
              >
                <span className="truncate font-semibold text-ink">{nombreCompleto(cliente)}</span>
                <span className="truncate text-[12.5px] text-ink-2">
                  {cliente.tipoDocumento} {cliente.nroDocumento}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
