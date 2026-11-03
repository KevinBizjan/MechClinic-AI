import type { IntervaloDTO } from '@taller/shared';
import { History, Plus, Search, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useEditarIntervalo, useIntervalos, useSubsistemas } from '../api';
import { DialogoIntervalo } from '../components/DialogoIntervalo';

type Edicion = { intervalo: IntervaloDTO | null } | null;

function CargandoIntervalos() {
  return (
    <EstadoCargando etiqueta="Cargando los intervalos">
      <div className="flex flex-wrap gap-2.5">
        <Skeleton className="h-11 w-full max-w-[280px] rounded-control" />
        <Skeleton className="h-11 w-[200px] rounded-control" />
        <Skeleton className="ml-auto h-11 w-[170px] rounded-control" />
      </div>
      <Skeleton className="mt-4 h-[64px] rounded-card" />
      <div className="mt-4 rounded-card border border-line bg-surface p-5">
        {['f1', 'f2', 'f3', 'f4', 'f5'].map((clave) => (
          <div key={clave} className="flex items-center gap-4 py-3">
            <Skeleton className="h-4 w-[220px] rounded-full" />
            <Skeleton className="h-6 w-[100px] rounded-compacto" />
            <Skeleton className="ml-auto h-6 w-11 rounded-full" />
          </div>
        ))}
      </div>
    </EstadoCargando>
  );
}

const Medida = ({ valor }: { valor: number | null }) => (
  <span className="font-mono text-[13.5px] text-ink">
    {valor === null ? '—' : valor.toLocaleString('es-AR')}
  </span>
);

/** /admin/catalogo/intervalos (M6-P7, app/intervalos.png): cada cuánto corresponde un servicio, por km y por tiempo. */
export function PaginaIntervalos() {
  const [busqueda, setBusqueda] = useState('');
  const [texto, setTexto] = useState('');
  const [subsistemaId, setSubsistemaId] = useState<number | null>(null);
  const subsistemas = useSubsistemas();
  const intervalos = useIntervalos({ q: texto, subsistemaId });
  const editar = useEditarIntervalo();
  const [edicion, setEdicion] = useState<Edicion>(null);

  // La búsqueda se aplica al dejar de escribir, no con cada tecla.
  useEffect(() => {
    const espera = setTimeout(() => setTexto(busqueda.trim()), 300);
    return () => clearTimeout(espera);
  }, [busqueda]);

  const alternarActivo = (intervalo: IntervaloDTO) =>
    editar.mutate(
      { id: intervalo.id, cambios: { activo: !intervalo.activo } },
      {
        onSuccess: (editado) =>
          toast.success(`«${editado.nombre}» quedó ${editado.activo ? 'activo' : 'inactivo'}.`),
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );

  if (intervalos.isPending) return <CargandoIntervalos />;
  if (intervalos.isError) {
    const error = intervalos.error;
    return (
      <EstadoError
        titulo="No pudimos cargar los intervalos"
        texto="No se pudo consultar el catálogo de intervalos. Ningún dato cambió."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => intervalos.refetch()}
      />
    );
  }

  const sinFiltros = texto === '' && subsistemaId === null;
  const lista = intervalos.data;

  return (
    <>
      {sinFiltros && lista.length === 0 ? (
        <EstadoVacio
          icono={History}
          titulo="Todavía no hay intervalos de mantenimiento"
          texto="Sin intervalos, el historial no calcula próximos servicios y el asistente no hace sugerencias."
          acciones={<Button onClick={() => setEdicion({ intervalo: null })}>Nuevo intervalo</Button>}
        />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full max-w-[280px]">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-ink-3"
                aria-hidden="true"
              />
              <Input
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Nombre del servicio"
                aria-label="Buscar por nombre del servicio"
                className="h-11 pl-10"
              />
            </div>
            <label className="flex items-center gap-2.5 text-[13.5px] text-ink-2">
              Subsistema
              <select
                value={subsistemaId ?? ''}
                onChange={(evento) =>
                  setSubsistemaId(evento.target.value ? Number(evento.target.value) : null)
                }
                className="h-11 rounded-control border border-line-input bg-surface px-3.5 text-[14.5px] text-ink"
              >
                <option value="">Todos</option>
                {subsistemas.data?.map((subsistema) => (
                  <option key={subsistema.id} value={subsistema.id}>
                    {subsistema.codigo}
                  </option>
                ))}
              </select>
            </label>
            <Button className="ml-auto" onClick={() => setEdicion({ intervalo: null })}>
              <Plus aria-hidden="true" />
              Nuevo intervalo
            </Button>
          </div>

          <aside className="flex items-start gap-3 rounded-card border border-ai-border bg-ai-soft px-4 py-3.5 text-[13.5px] leading-snug text-ai-ink">
            <Sparkles className="mt-0.5 size-[18px] shrink-0" aria-hidden="true" />
            <p>
              Estos intervalos alimentan la tarjeta <strong>Próximos servicios</strong> del historial y las
              respuestas del asistente. Sin un intervalo cargado, no hay sugerencia: el asistente nunca usa
              cifras de fabricante que el taller no confirmó.
            </p>
          </aside>

          <section className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead className="bg-surface-2 text-[11.5px] font-bold tracking-[.08em] text-ink-2 uppercase">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">
                      Servicio
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Subsistema
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Repuesto vinculado
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Cada km
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Cada meses
                    </th>
                    <th scope="col" className="px-3 py-3.5">
                      Activo
                    </th>
                    <th scope="col" className="px-5 py-3.5">
                      <span className="sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lista.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-5 py-8 text-center text-[13.5px] text-ink-2">
                        Ningún intervalo coincide con la búsqueda.
                      </td>
                    </tr>
                  )}
                  {lista.map((intervalo) => (
                    <tr key={intervalo.id} className="border-t border-line-soft">
                      <td className="px-5 py-4 text-[14.5px] font-semibold text-ink">{intervalo.nombre}</td>
                      <td className="px-3 py-4">
                        <span className="rounded-compacto bg-surface-2 px-2.5 py-1 font-mono text-[11.5px] font-semibold text-ink">
                          {intervalo.subsistema.codigo}
                        </span>
                      </td>
                      <td className="px-3 py-4 text-[14px]">
                        {intervalo.repuesto ? (
                          <span className="text-ink">{intervalo.repuesto.descripcion}</span>
                        ) : (
                          <span className="text-ink-2">Sin vínculo (match aproximado)</span>
                        )}
                      </td>
                      <td className="px-3 py-4">
                        <Medida valor={intervalo.intervaloKm} />
                      </td>
                      <td className="px-3 py-4">
                        <Medida valor={intervalo.intervaloMeses} />
                      </td>
                      <td className="px-3 py-4">
                        <Switch
                          checked={intervalo.activo}
                          onCheckedChange={() => alternarActivo(intervalo)}
                          disabled={editar.isPending}
                          aria-label={`${intervalo.activo ? 'Desactivar' : 'Activar'} ${intervalo.nombre}`}
                        />
                      </td>
                      <td className="px-5 py-4 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          aria-label={`Editar ${intervalo.nombre}`}
                          onClick={() => setEdicion({ intervalo })}
                        >
                          Editar
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      <DialogoIntervalo
        abierto={edicion !== null}
        intervalo={edicion?.intervalo ?? null}
        onCerrar={() => setEdicion(null)}
        onGuardado={(guardado, esAlta) => {
          toast.success(esAlta ? `«${guardado.nombre}» agregado.` : 'Cambios guardados.');
          setEdicion(null);
        }}
      />
    </>
  );
}
