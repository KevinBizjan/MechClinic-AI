import type { RepuestoDTO } from '@taller/shared';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Money } from '@/components/Money';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBuscarRepuestos, useConfiguracion } from '@/features/catalogo/api';
import { mensajeDeError } from '@/lib/formularios';
import { cn } from '@/lib/utils';
import { useCrearItem } from '../api';

type Modo = 'REPUESTO' | 'LIBRE' | 'MANO_OBRA';

const MODOS: { valor: Modo; etiqueta: string }[] = [
  { valor: 'REPUESTO', etiqueta: 'Repuesto del catálogo' },
  { valor: 'LIBRE', etiqueta: 'Ítem libre' },
  { valor: 'MANO_OBRA', etiqueta: 'Mano de obra' },
];

const MONTO_VALIDO = /^\d{1,12}(\.\d{1,2})?$/;

function SegmentoModo({ modo, onCambiar }: { modo: Modo; onCambiar: (modo: Modo) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Tipo de ítem a agregar"
      className="inline-flex w-fit gap-1 rounded-control bg-segmentado p-1"
    >
      {MODOS.map((opcion) => (
        <button
          key={opcion.valor}
          type="button"
          role="tab"
          aria-selected={modo === opcion.valor}
          onClick={() => onCambiar(opcion.valor)}
          className={cn(
            'rounded-compacto px-3 py-1.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors duration-150',
            modo === opcion.valor ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink',
          )}
        >
          {opcion.etiqueta}
        </button>
      ))}
    </div>
  );
}

function FormularioRepuesto({ renglonId, presupuestoId }: { renglonId: number; presupuestoId: number }) {
  const [busqueda, setBusqueda] = useState('');
  const [elegido, setElegido] = useState<RepuestoDTO | null>(null);
  const [cantidad, setCantidad] = useState('1');
  const resultados = useBuscarRepuestos(busqueda);
  const crearItem = useCrearItem(presupuestoId);

  const agregar = () => {
    const cantidadNumero = Number(cantidad);
    if (!elegido || !Number.isFinite(cantidadNumero) || cantidadNumero <= 0) return;
    crearItem.mutate(
      { renglonId, datos: { tipo: 'REPUESTO', repuestoId: elegido.id, cantidad: cantidadNumero } },
      {
        onSuccess: () => {
          setElegido(null);
          setBusqueda('');
          setCantidad('1');
        },
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  if (elegido) {
    return (
      <div className="flex flex-wrap items-center gap-2.5 rounded-control border border-line-input bg-surface-2 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-medium text-ink">{elegido.descripcion}</p>
          <Money value={elegido.precioReferencia} className="text-[12px] text-ink-2" />
        </div>
        <Input
          type="number"
          min="1"
          step="1"
          inputMode="numeric"
          aria-label="Cantidad"
          value={cantidad}
          onChange={(evento) => setCantidad(evento.target.value)}
          className="h-9 w-20 px-2 text-center text-[13px]"
        />
        <Button type="button" size="sm" disabled={crearItem.isPending} onClick={agregar}>
          Agregar
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setElegido(null)}>
          Cancelar
        </Button>
      </div>
    );
  }

  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
        aria-hidden="true"
      />
      <Input
        value={busqueda}
        onChange={(evento) => setBusqueda(evento.target.value)}
        placeholder="Buscar por código o descripción"
        aria-label="Buscar repuesto del catálogo"
        className="h-10 pl-9 text-[13.5px]"
      />
      {busqueda.trim().length > 1 && (
        <div className="relative z-10 mt-1.5 max-h-56 overflow-y-auto rounded-control border border-line bg-surface shadow-elevada">
          {resultados.isLoading && <p className="px-3 py-2.5 text-[13px] text-ink-2">Buscando…</p>}
          {resultados.isSuccess && resultados.data.length === 0 && (
            <p className="px-3 py-2.5 text-[13px] text-ink-2">No encontramos repuestos con ese texto.</p>
          )}
          {resultados.data?.map((repuesto) => (
            <button
              key={repuesto.id}
              type="button"
              onClick={() => setElegido(repuesto)}
              className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-[13.5px] hover:bg-canvas"
            >
              <span className="min-w-0 flex-1 truncate text-ink">
                <span className="font-mono text-[12px] text-ink-2">{repuesto.codigo}</span> ·{' '}
                {repuesto.descripcion}
              </span>
              <Money value={repuesto.precioReferencia} className="shrink-0 text-[12.5px] text-ink-2" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function FormularioLibre({ renglonId, presupuestoId }: { renglonId: number; presupuestoId: number }) {
  const [descripcion, setDescripcion] = useState('');
  const [precioUnitario, setPrecioUnitario] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const crearItem = useCrearItem(presupuestoId);

  const cantidadNumero = Number(cantidad);
  const valido =
    descripcion.trim().length > 0 &&
    MONTO_VALIDO.test(precioUnitario.trim()) &&
    Number.isFinite(cantidadNumero) &&
    cantidadNumero > 0;

  const agregar = () => {
    if (!valido) return;
    crearItem.mutate(
      {
        renglonId,
        datos: {
          tipo: 'REPUESTO',
          descripcion: descripcion.trim(),
          precioUnitario: precioUnitario.trim(),
          cantidad: cantidadNumero,
        },
      },
      {
        onSuccess: () => {
          setDescripcion('');
          setPrecioUnitario('');
          setCantidad('1');
        },
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Input
        value={descripcion}
        onChange={(evento) => setDescripcion(evento.target.value)}
        placeholder="Descripción del ítem"
        aria-label="Descripción del ítem libre"
        className="h-10 min-w-[180px] flex-1 text-[13.5px]"
      />
      <Input
        value={precioUnitario}
        onChange={(evento) => setPrecioUnitario(evento.target.value)}
        placeholder="Precio unitario"
        inputMode="decimal"
        aria-label="Precio unitario"
        className="h-10 w-32 text-[13.5px]"
      />
      <Input
        type="number"
        min="1"
        step="1"
        inputMode="numeric"
        value={cantidad}
        onChange={(evento) => setCantidad(evento.target.value)}
        aria-label="Cantidad"
        className="h-10 w-20 text-center text-[13.5px]"
      />
      <Button type="button" size="sm" disabled={!valido || crearItem.isPending} onClick={agregar}>
        Agregar
      </Button>
    </div>
  );
}

function FormularioManoObra({ renglonId, presupuestoId }: { renglonId: number; presupuestoId: number }) {
  const configuracion = useConfiguracion();
  const [descripcion, setDescripcion] = useState('');
  const [horas, setHoras] = useState('1');
  const crearItem = useCrearItem(presupuestoId);

  const horasNumero = Number(horas);
  const valido = Number.isFinite(horasNumero) && horasNumero > 0;

  const agregar = () => {
    if (!valido) return;
    crearItem.mutate(
      {
        renglonId,
        datos: { tipo: 'MANO_OBRA', cantidad: horasNumero, descripcion: descripcion.trim() || undefined },
      },
      {
        onSuccess: () => {
          setDescripcion('');
          setHoras('1');
        },
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12.5px] text-ink-2">
        Tarifa vigente:{' '}
        {configuracion.data ? (
          <Money value={configuracion.data.tarifaHoraManoObra} className="font-semibold text-ink" />
        ) : (
          '—'
        )}{' '}
        por hora
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          value={descripcion}
          onChange={(evento) => setDescripcion(evento.target.value)}
          placeholder="Descripción (opcional)"
          aria-label="Descripción de la mano de obra"
          className="h-10 min-w-[180px] flex-1 text-[13.5px]"
        />
        <Input
          type="number"
          min="0.5"
          step="0.5"
          inputMode="decimal"
          value={horas}
          onChange={(evento) => setHoras(evento.target.value)}
          aria-label="Horas"
          className="h-10 w-24 text-center text-[13.5px]"
        />
        <Button
          type="button"
          size="sm"
          disabled={!valido || crearItem.isPending || !configuracion.data}
          onClick={agregar}
        >
          Agregar
        </Button>
      </div>
    </div>
  );
}

/** Carga de ítems de un renglón (app/presupuesto-borrador.png): catálogo, libre o mano de obra. */
export function AgregarItem({ presupuestoId, renglonId }: { presupuestoId: number; renglonId: number }) {
  const [modo, setModo] = useState<Modo>('REPUESTO');

  return (
    <div className="flex flex-col gap-3">
      <SegmentoModo modo={modo} onCambiar={setModo} />
      {modo === 'REPUESTO' && <FormularioRepuesto renglonId={renglonId} presupuestoId={presupuestoId} />}
      {modo === 'LIBRE' && <FormularioLibre renglonId={renglonId} presupuestoId={presupuestoId} />}
      {modo === 'MANO_OBRA' && <FormularioManoObra renglonId={renglonId} presupuestoId={presupuestoId} />}
    </div>
  );
}
