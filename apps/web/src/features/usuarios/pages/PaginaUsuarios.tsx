import type { EmpleadoDTO, RolEmpleado } from '@taller/shared';
import { Plus, Search, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Confirmacion } from '@/components/Confirmacion';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { type FiltrosEmpleados, useCambiarActivo, useEmpleados } from '../api';
import { DialogoEmpleado, nombreCompleto } from '../components/DialogoEmpleado';
import { DialogoPasswordTemporal, type PasswordTemporal } from '../components/DialogoPasswordTemporal';
import { TablaEmpleados } from '../components/TablaEmpleados';

const FILTROS_ROL: { valor: 'TODOS' | RolEmpleado; etiqueta: string }[] = [
  { valor: 'TODOS', etiqueta: 'Todos' },
  { valor: 'ADMIN', etiqueta: 'Admin' },
  { valor: 'MECANICO', etiqueta: 'Mecánico' },
];

type Edicion = { empleado: EmpleadoDTO | null } | null;

/** Filtros en la URL: la búsqueda sobrevive a una recarga y se puede compartir. */
function useFiltros(): [FiltrosEmpleados, (cambios: Partial<FiltrosEmpleados>) => void] {
  const [parametros, setParametros] = useSearchParams();
  const rol = parametros.get('rol');
  const filtros: FiltrosEmpleados = {
    q: parametros.get('q') ?? '',
    rol: rol === 'ADMIN' || rol === 'MECANICO' ? rol : null,
    page: Math.max(1, Number(parametros.get('page')) || 1),
  };
  const cambiar = useCallback(
    (cambios: Partial<FiltrosEmpleados>) =>
      setParametros(
        (anteriores) => {
          const nuevos = new URLSearchParams(anteriores);
          for (const [clave, valor] of Object.entries(cambios)) {
            if (valor === null || valor === '' || (clave === 'page' && valor === 1)) nuevos.delete(clave);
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

function CargandoUsuarios() {
  return (
    <EstadoCargando etiqueta="Cargando los usuarios">
      <div className="flex flex-wrap gap-2.5">
        <Skeleton className="h-11 w-full max-w-[300px] rounded-control" />
        <Skeleton className="h-11 w-[250px] rounded-control" />
        <Skeleton className="ml-auto h-11 w-[170px] rounded-control" />
      </div>
      <div className="mt-4 rounded-card border border-line bg-surface p-5">
        {['f1', 'f2', 'f3', 'f4', 'f5'].map((clave) => (
          <div key={clave} className="flex items-center gap-3 py-2.5">
            <Skeleton className="size-[38px] rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-full max-w-[330px] rounded-full" />
              <Skeleton className="h-3 w-full max-w-[200px] rounded-full" />
            </div>
            <Skeleton className="h-6 w-[90px] rounded-full" />
          </div>
        ))}
      </div>
    </EstadoCargando>
  );
}

/** /admin/usuarios (M2-P7): gestión de empleados del taller, sólo ADMIN. */
export function PaginaUsuarios() {
  const yo = useUsuarioActual();
  const [filtros, cambiarFiltros] = useFiltros();
  const empleados = useEmpleados(filtros);
  const cambiarActivo = useCambiarActivo();

  const [busqueda, setBusqueda] = useState(filtros.q);
  const [edicion, setEdicion] = useState<Edicion>(null);
  const [aConfirmar, setAConfirmar] = useState<EmpleadoDTO | null>(null);
  const [temporal, setTemporal] = useState<PasswordTemporal | null>(null);

  // La búsqueda se aplica al dejar de escribir, no con cada tecla.
  useEffect(() => {
    const espera = setTimeout(() => {
      if (busqueda.trim() !== filtros.q) cambiarFiltros({ q: busqueda.trim(), page: 1 });
    }, 300);
    return () => clearTimeout(espera);
  }, [busqueda, filtros.q, cambiarFiltros]);

  const abrirEdicion = useCallback((empleado: EmpleadoDTO) => setEdicion({ empleado }), []);
  const pedirConfirmacion = useCallback((empleado: EmpleadoDTO) => setAConfirmar(empleado), []);

  const confirmarCambioActivo = () => {
    if (!aConfirmar) return;
    cambiarActivo.mutate(
      { id: aConfirmar.id, activo: !aConfirmar.activo },
      {
        onSuccess: (empleado) => {
          toast.success(`${nombreCompleto(empleado)} quedó ${empleado.activo ? 'activo' : 'inactivo'}.`);
          setAConfirmar(null);
        },
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  if (empleados.isPending) return <CargandoUsuarios />;
  if (empleados.isError) {
    const error = empleados.error;
    return (
      <EstadoError
        titulo="No pudimos cargar los usuarios"
        texto="No se pudo consultar la lista de empleados. Ninguna cuenta cambió."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => empleados.refetch()}
      />
    );
  }

  const { data: pagina } = empleados;
  const sinFiltros = !filtros.q && !filtros.rol && filtros.page === 1;
  const soloYo = pagina.meta.total === 0 || (pagina.meta.total === 1 && pagina.data[0]?.id === yo.id);
  const totalPaginas = Math.max(1, Math.ceil(pagina.meta.total / pagina.meta.pageSize));

  return (
    <>
      {sinFiltros && soloYo ? (
        <EstadoVacio
          icono={Users}
          titulo="No hay otros empleados cargados"
          texto="Sumá a los mecánicos para poder asignarles órdenes de trabajo."
          acciones={<Button onClick={() => setEdicion({ empleado: null })}>Nuevo empleado</Button>}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full max-w-[300px]">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3"
                aria-hidden="true"
              />
              <Input
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Nombre o email"
                aria-label="Buscar por nombre o email"
                className="h-11 pl-10"
              />
            </div>
            <ToggleGroup
              type="single"
              value={filtros.rol ?? 'TODOS'}
              onValueChange={(valor) => {
                if (valor)
                  cambiarFiltros({ rol: valor === 'TODOS' ? null : (valor as RolEmpleado), page: 1 });
              }}
              aria-label="Filtrar por rol"
              className="rounded-control bg-segmentado p-1"
            >
              {FILTROS_ROL.map(({ valor, etiqueta }) => (
                <ToggleGroupItem
                  key={valor}
                  value={valor}
                  className="h-9 rounded-compacto px-4 text-[14px] font-semibold text-ink-2 data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-card"
                >
                  {etiqueta}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button className="ml-auto" onClick={() => setEdicion({ empleado: null })}>
              <Plus aria-hidden="true" />
              Nuevo empleado
            </Button>
          </div>

          <section className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
            <div className="overflow-x-auto">
              <TablaEmpleados
                empleados={pagina.data}
                idPropio={yo.id}
                onEditar={abrirEdicion}
                onCambiarActivo={pedirConfirmacion}
              />
            </div>
            <footer className="flex items-center justify-between gap-3 border-t border-line-soft px-5 py-3">
              <p className="text-[13px] text-ink-2">
                {pagina.data.length} de {pagina.meta.total} empleados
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
            </footer>
          </section>
        </div>
      )}

      <DialogoEmpleado
        abierto={edicion !== null}
        empleado={edicion?.empleado ?? null}
        esPropio={edicion?.empleado?.id === yo.id}
        onCerrar={() => setEdicion(null)}
        onPasswordTemporal={setTemporal}
      />
      <DialogoPasswordTemporal temporal={temporal} onCerrar={() => setTemporal(null)} />
      {aConfirmar && (
        <Confirmacion
          abierta
          onAbiertaChange={(abierta) => !abierta && setAConfirmar(null)}
          titulo={`¿${aConfirmar.activo ? 'Desactivar' : 'Reactivar'} a ${nombreCompleto(aConfirmar)}?`}
          descripcion={
            aConfirmar.activo
              ? 'Ya no podrá iniciar sesión. Sus órdenes, presupuestos e historial se conservan.'
              : 'Va a poder volver a iniciar sesión con su contraseña actual.'
          }
          accion={aConfirmar.activo ? 'Desactivar' : 'Reactivar'}
          variante={aConfirmar.activo ? 'destructive' : 'default'}
          pendiente={cambiarActivo.isPending}
          onConfirmar={confirmarCambioActivo}
        />
      )}
    </>
  );
}
