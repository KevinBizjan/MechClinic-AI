import type { ClienteDTO } from '@taller/shared';
import { Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { DialogoPasswordTemporal, type PasswordTemporal } from '@/components/DialogoPasswordTemporal';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { type FiltrosClientes, useCliente, useClientes } from '../api';
import { DialogoAccesoWeb } from '../components/DialogoAccesoWeb';
import { DialogoCliente } from '../components/DialogoCliente';
import { FichaCliente } from '../components/FichaCliente';
import { ListaClientes } from '../components/ListaClientes';

type Edicion = { cliente: ClienteDTO | null } | null;

/** Filtros en la URL: la búsqueda sobrevive a una recarga y se puede compartir. */
function useFiltros(): [FiltrosClientes, (cambios: Partial<FiltrosClientes>) => void] {
  const [parametros, setParametros] = useSearchParams();
  const filtros: FiltrosClientes = {
    q: parametros.get('q') ?? '',
    page: Math.max(1, Number(parametros.get('page')) || 1),
  };
  const cambiar = useCallback(
    (cambios: Partial<FiltrosClientes>) =>
      setParametros(
        (anteriores) => {
          const nuevos = new URLSearchParams(anteriores);
          for (const [clave, valor] of Object.entries(cambios)) {
            if (valor === '' || (clave === 'page' && valor === 1)) nuevos.delete(clave);
            else nuevos.set(clave, String(valor));
          }
          return nuevos;
        },
        { replace: true },
      ),
    [setParametros],
  );
  return [filtros, cambiar];
}

function CargandoClientes() {
  return (
    <EstadoCargando etiqueta="Cargando los clientes">
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <Skeleton className="h-[560px] rounded-card" />
        <div className="flex flex-col gap-4">
          <Skeleton className="h-[110px] rounded-card" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Skeleton className="h-[150px] rounded-control" />
            <Skeleton className="h-[150px] rounded-control" />
          </div>
        </div>
      </div>
    </EstadoCargando>
  );
}

/** /taller/clientes y /taller/clientes/:id (app/clientes.png, M3-P4): clientes y, con P3-P5, sus vehículos. */
export function PaginaClientes() {
  const yo = useUsuarioActual();
  const puedeEscribir = yo.rol === 'ADMIN';
  const navigate = useNavigate();
  const { id } = useParams();
  const seleccionadoId = id ? Number(id) : null;

  const [filtros, cambiarFiltros] = useFiltros();
  const clientes = useClientes(filtros);
  const seleccionado = useCliente(seleccionadoId);

  const [busqueda, setBusqueda] = useState(filtros.q);
  const [edicion, setEdicion] = useState<Edicion>(null);
  const [paraAccesoWeb, setParaAccesoWeb] = useState<ClienteDTO | null>(null);
  const [temporal, setTemporal] = useState<PasswordTemporal | null>(null);

  // La búsqueda se aplica al dejar de escribir, no con cada tecla.
  useEffect(() => {
    const espera = setTimeout(() => {
      if (busqueda.trim() !== filtros.q) cambiarFiltros({ q: busqueda.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(espera);
  }, [busqueda, filtros.q, cambiarFiltros]);

  const alCrear = useCallback(
    (cliente: ClienteDTO) => navigate(`/taller/clientes/${cliente.id}`),
    [navigate],
  );

  if (clientes.isPending) return <CargandoClientes />;
  if (clientes.isError) {
    const error = clientes.error;
    return (
      <EstadoError
        titulo="No pudimos cargar los clientes"
        texto="No se pudo consultar la lista de titulares y vehículos. Los datos no se modificaron."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => clientes.refetch()}
      />
    );
  }

  const { data: pagina } = clientes;
  const sinFiltros = !filtros.q && filtros.page === 1;
  if (sinFiltros && pagina.meta.total === 0) {
    return (
      <EstadoVacio
        icono={Users}
        titulo="Todavía no hay clientes cargados"
        texto="Los clientes se registran solos cuando crean su cuenta, o los podés dar de alta en mostrador."
        acciones={
          puedeEscribir && <Button onClick={() => setEdicion({ cliente: null })}>Nuevo cliente</Button>
        }
      />
    );
  }

  const totalPaginas = Math.max(1, Math.ceil(pagina.meta.total / pagina.meta.pageSize));

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        <div className={seleccionadoId !== null ? 'hidden lg:block' : undefined}>
          <ListaClientes
            clientes={pagina.data}
            seleccionadoId={seleccionadoId}
            busqueda={busqueda}
            onBuscar={setBusqueda}
            total={pagina.meta.total}
            puedeCrear={puedeEscribir}
            onNuevo={() => setEdicion({ cliente: null })}
          />
          {totalPaginas > 1 && (
            <div className="mt-3 flex items-center justify-between gap-3">
              <p className="text-[13px] text-ink-2">
                Página {pagina.meta.page} de {totalPaginas}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filtros.page <= 1}
                  onClick={() => cambiarFiltros({ page: filtros.page - 1 })}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={filtros.page >= totalPaginas}
                  onClick={() => cambiarFiltros({ page: filtros.page + 1 })}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className={seleccionadoId === null ? 'hidden lg:block' : undefined}>
          {seleccionadoId === null ? (
            <div className="flex h-full min-h-[300px] items-center justify-center rounded-card border border-dashed border-line-input bg-surface px-6 text-center">
              <p className="text-[13.5px] text-ink-2">Elegí un cliente de la lista para ver su ficha.</p>
            </div>
          ) : seleccionado.isPending ? (
            <Skeleton className="h-[400px] rounded-card" />
          ) : seleccionado.isError ? (
            <EstadoError
              titulo="No pudimos cargar este cliente"
              code={seleccionado.error instanceof ErrorApi ? seleccionado.error.code : 'ERROR_INESPERADO'}
              requestId={seleccionado.error instanceof ErrorApi ? seleccionado.error.requestId : null}
              onReintentar={() => seleccionado.refetch()}
            />
          ) : (
            <FichaCliente
              cliente={seleccionado.data}
              puedeEditar={puedeEscribir}
              onEditar={() => setEdicion({ cliente: seleccionado.data })}
              onHabilitarAccesoWeb={() => setParaAccesoWeb(seleccionado.data)}
            />
          )}
        </div>
      </div>

      <DialogoCliente
        abierto={edicion !== null}
        cliente={edicion?.cliente ?? null}
        onCerrar={() => setEdicion(null)}
        onCreado={alCrear}
      />
      <DialogoAccesoWeb
        cliente={paraAccesoWeb}
        onCerrar={() => setParaAccesoWeb(null)}
        onHabilitado={(datos) => {
          setParaAccesoWeb(null);
          setTemporal(datos);
          toast.success(`Acceso web habilitado para ${datos.nombre}.`);
        }}
      />
      <DialogoPasswordTemporal temporal={temporal} onCerrar={() => setTemporal(null)} />
    </>
  );
}
