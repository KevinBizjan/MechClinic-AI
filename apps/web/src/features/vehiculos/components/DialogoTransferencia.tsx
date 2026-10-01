import { zodResolver } from '@hookform/resolvers/zod';
import { type ClienteDTO, transferenciaSchema, type VehiculoDTO } from '@taller/shared';
import { Search, X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useClientes } from '@/features/clientes/api';
import { nombreCompleto } from '@/features/clientes/components/DialogoCliente';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useTransferirVehiculo } from '../api';

const hoy = () => new Date().toISOString().slice(0, 10);
const desdeSchema = transferenciaSchema.pick({ desde: true });

interface DialogoTransferenciaProps {
  /** `null`: cerrado. */
  vehiculo: VehiculoDTO | null;
  onCerrar: () => void;
  onTransferido: () => void;
}

/** Transferencia de titularidad (V-2, sólo ADMIN). Sin imagen propia: docs/wireframes "Sin dibujar". */
export function DialogoTransferencia({ vehiculo, onCerrar, onTransferido }: DialogoTransferenciaProps) {
  return (
    <Dialog open={vehiculo !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[560px] rounded-modal p-7 shadow-modal">
        {vehiculo && (
          <FormularioTransferencia vehiculo={vehiculo} onCerrar={onCerrar} onTransferido={onTransferido} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function BuscadorCliente({
  seleccionado,
  onSeleccionar,
}: {
  seleccionado: ClienteDTO | null;
  onSeleccionar: (cliente: ClienteDTO | null) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const resultados = useClientes({ q: busqueda, page: 1 });

  if (seleccionado) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-control border border-line-input bg-surface-2 px-3.5 py-2.5">
        <span className="min-w-0">
          <span className="block truncate font-semibold text-ink">{nombreCompleto(seleccionado)}</span>
          <span className="block truncate text-[12.5px] text-ink-2">
            {seleccionado.tipoDocumento} {seleccionado.nroDocumento}
          </span>
        </span>
        <Button type="button" variant="ghost" size="sm" onClick={() => onSeleccionar(null)}>
          <X aria-hidden="true" />
          Cambiar
        </Button>
      </div>
    );
  }

  return (
    <div>
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <Input
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
          placeholder="Nombre o documento del nuevo titular"
          aria-label="Buscar el nuevo titular por nombre o documento"
          className="h-11 pl-10"
        />
      </div>
      {busqueda.trim() !== '' && resultados.data && (
        <ul className="mt-2 max-h-[180px] overflow-y-auto rounded-control border border-line-soft">
          {resultados.data.data.length === 0 ? (
            <li className="px-3.5 py-3 text-[13px] text-ink-2">Ningún cliente coincide.</li>
          ) : (
            resultados.data.data.map((cliente) => (
              <li key={cliente.id}>
                <button
                  type="button"
                  onClick={() => onSeleccionar(cliente)}
                  className="flex w-full flex-col items-start gap-0.5 px-3.5 py-2.5 text-left hover:bg-surface-2"
                >
                  <span className="font-semibold text-ink">{nombreCompleto(cliente)}</span>
                  <span className="text-[12.5px] text-ink-2">
                    {cliente.tipoDocumento} {cliente.nroDocumento}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function FormularioTransferencia({
  vehiculo,
  onCerrar,
  onTransferido,
}: {
  vehiculo: VehiculoDTO;
  onCerrar: () => void;
  onTransferido: () => void;
}) {
  const [seleccionado, setSeleccionado] = useState<ClienteDTO | null>(null);
  const transferir = useTransferirVehiculo();
  const form = useForm<{ desde: string }>({
    resolver: zodResolver(desdeSchema),
    mode: 'onTouched',
    defaultValues: { desde: hoy() },
  });

  const guardar = form.handleSubmit(({ desde }) => {
    if (!seleccionado) return;
    transferir.mutate(
      { id: vehiculo.id, datos: { clienteId: seleccionado.id, desde } },
      {
        onSuccess: onTransferido,
        onError: (error) => {
          if (error instanceof ErrorApi && error.code === 'FECHA_INVALIDA') {
            form.setError('desde', { type: 'server', message: error.message }, { shouldFocus: true });
          }
        },
      },
    );
  });

  const error = transferir.error;
  const esDeFecha = error instanceof ErrorApi && error.code === 'FECHA_INVALIDA';

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          Transferir <PatenteBadge patente={vehiculo.patente} className="mx-1 align-middle" />
        </DialogTitle>
        <DialogDescription className="text-ink-2">
          {vehiculo.titular ? `Titular actual: ${nombreCompleto(vehiculo.titular)}. ` : ''}
          Cierra la titularidad vigente y abre una nueva: es una sola operación, no se puede deshacer.
        </DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !esDeFecha && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <div>
            <p className="mb-1.5 text-[13.5px] font-medium text-ink">Nuevo titular</p>
            <BuscadorCliente seleccionado={seleccionado} onSeleccionar={setSeleccionado} />
          </div>
          <FormField
            control={form.control}
            name="desde"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Transferir desde</FormLabel>
                <FormControl>
                  <Input type="date" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={!seleccionado || transferir.isPending}>
              Transferir
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
