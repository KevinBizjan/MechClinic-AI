import type { EstadoVisibleOT, OrdenTrabajoDTO, ProximoServicioDTO, TurnoDTO } from '@taller/shared';
import { ESTADOS_VISIBLES_OT } from '@taller/shared';
import { CalendarClock, CarFront, Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { ETIQUETA_ESTADO_VISIBLE_OT } from '@/components/EstadoOtBadge';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useProximosServicios } from '@/features/historial/api';
import { useMisOrdenes } from '@/features/ordenes/api';
import { useTurnosProximos } from '@/features/turnos/api';
import { formatearDiaYHora, formatearFecha } from '@/lib/fechas';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';

const PASOS: EstadoVisibleOT[] = ESTADOS_VISIBLES_OT.filter(
  (estado) => estado !== 'CANCELADA' && estado !== 'RECHAZADO',
);
const ESTADOS_CERRADOS: EstadoVisibleOT[] = ['ENTREGADO', 'CANCELADA', 'RECHAZADO'];
const SUGERENCIAS = [
  'Me chirrían los frenos cuando freno fuerte',
  '¿Cuándo se cambió la correa de distribución?',
  '¿Qué revisiones me tocan según mis km?',
];
const SERVICIOS_MAX = 3;

function CargandoPanelCliente() {
  return (
    <EstadoCargando etiqueta="Cargando tu panel">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-[176px]" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-[320px]" />
          <Skeleton className="h-[320px]" />
        </div>
      </div>
    </EstadoCargando>
  );
}

/** Barra de 6 pasos con su nombre (app/panel-cliente.png): llenos hasta el actual, el actual en blanco. */
function PasosDeLaOrden({ estado }: { estado: EstadoVisibleOT }) {
  const actual = PASOS.indexOf(estado);
  return (
    <ol className="mt-5 grid grid-cols-3 gap-x-2 gap-y-3 sm:grid-cols-6">
      {PASOS.map((paso, i) => (
        <li key={paso} aria-current={i === actual ? 'step' : undefined}>
          <span className={cn('block h-1.5 rounded-full', i <= actual ? 'bg-brand' : 'bg-white/15')} />
          <span
            className={cn(
              'mt-2 block text-[12.5px]',
              i === actual ? 'font-semibold text-white' : 'text-white/55',
            )}
          >
            {ETIQUETA_ESTADO_VISIBLE_OT[paso]}
          </span>
        </li>
      ))}
    </ol>
  );
}

function OrdenActiva({ orden }: { orden: OrdenTrabajoDTO }) {
  const { vehiculo } = orden;
  return (
    <section aria-label="Tu orden en curso" className="rounded-panel bg-ink p-6 text-white shadow-elevada">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-[52px] shrink-0 place-items-center rounded-control bg-white/10">
            <CarFront className="size-6 text-white/80" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-3">
              <span className="font-display text-[22px] font-semibold">
                {vehiculo.marca} {vehiculo.modelo}
              </span>
              <PatenteBadge patente={vehiculo.patente} className="text-[12px]" />
            </p>
            <p className="mt-1 text-[13px] text-white/70">
              Orden OT-{String(orden.id).padStart(6, '0')} · ingresó el {formatearFecha(orden.ingresadoEn)}{' '}
              con {orden.kmIngreso.toLocaleString('es-AR')} km · motivo: {orden.motivoIngreso}
            </p>
          </div>
        </div>
        {orden.presupuestoVigenteId !== null && orden.estadoVisible === 'PRESUPUESTADO' ? (
          <Button size="lg" asChild>
            <Link to={`/cliente/presupuestos/${orden.presupuestoVigenteId}`}>Revisar presupuesto</Link>
          </Button>
        ) : (
          <Button size="lg" variant="outline" asChild>
            <Link to="/cliente/ordenes">Ver mis órdenes</Link>
          </Button>
        )}
      </div>
      <PasosDeLaOrden estado={orden.estadoVisible} />
    </section>
  );
}

function ProximoTurno({ turno }: { turno: TurnoDTO }) {
  const confirmado = turno.estado === 'CONFIRMADO';
  return (
    <section aria-label="Tu próximo turno" className="rounded-panel bg-ink p-6 text-white shadow-elevada">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="grid size-[52px] shrink-0 place-items-center rounded-control bg-white/10">
            <CalendarClock className="size-6 text-white/80" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-3">
              <span className="font-display text-[22px] font-semibold">
                {turno.vehiculo.marca} {turno.vehiculo.modelo}
              </span>
              <PatenteBadge patente={turno.vehiculo.patente} className="text-[12px]" />
            </p>
            <p className="mt-1 text-[13px] text-white/70">
              {confirmado ? 'Turno confirmado' : 'Turno pre-reservado, falta que el taller lo confirme'}:{' '}
              {formatearDiaYHora(turno.inicio)}
            </p>
          </div>
        </div>
        <Button size="lg" variant="outline" asChild>
          <Link to="/cliente/turnos">Ver mis turnos</Link>
        </Button>
      </div>
    </section>
  );
}

function textoDeFaltante(servicio: ProximoServicioDTO): string {
  if (servicio.nuncaRegistrado) return 'Sin registro todavía';
  if (servicio.faltanKm !== null) {
    const km = Math.abs(servicio.faltanKm).toLocaleString('es-AR');
    return servicio.faltanKm < 0 ? `Pasado por ${km} km` : `Faltan ${km} km`;
  }
  if (servicio.faltanDias !== null) {
    return servicio.faltanDias < 0
      ? `Pasado por ${-servicio.faltanDias} días`
      : `Faltan ${servicio.faltanDias} días`;
  }
  return 'Sin dato';
}

function ProximosServicios({ vehiculoId }: { vehiculoId: number }) {
  const proximos = useProximosServicios(vehiculoId);
  const servicios = (proximos.data?.servicios ?? [])
    .filter((s) => s.progreso !== null)
    .sort((a, b) => (b.progreso ?? 0) - (a.progreso ?? 0))
    .slice(0, SERVICIOS_MAX);

  return (
    <section aria-labelledby="titulo-proximos" className="rounded-panel border border-line bg-surface p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="titulo-proximos" className="font-display text-[19px] font-semibold text-ink">
          Próximos servicios
        </h2>
        <Link to="/cliente/vehiculos" className="text-[13px] font-semibold text-brand hover:underline">
          Mis vehículos
        </Link>
      </div>
      {proximos.isPending && <Skeleton className="mt-5 h-32" />}
      {proximos.isError && (
        <p className="mt-4 text-[13.5px] text-ink-2">
          No pudimos calcular los próximos servicios.{' '}
          <button
            type="button"
            className="font-semibold text-brand underline"
            onClick={() => proximos.refetch()}
          >
            Reintentar
          </button>
        </p>
      )}
      {proximos.isSuccess &&
        (servicios.length === 0 ? (
          <p className="mt-4 text-[13.5px] text-ink-2">
            Todavía no hay servicios para calcular: el taller carga los intervalos y se calculan con el último
            servicio registrado de tu vehículo.
          </p>
        ) : (
          <>
            <ul className="mt-5 flex flex-col gap-5">
              {servicios.map((servicio) => (
                <li key={servicio.intervaloId}>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[14.5px] font-semibold text-ink">{servicio.nombre}</span>
                    <span className="text-[13px] text-ink-2">{textoDeFaltante(servicio)}</span>
                  </div>
                  <div
                    className="mt-2 h-2 overflow-hidden rounded-full bg-line"
                    role="progressbar"
                    aria-label={`Avance hacia ${servicio.nombre}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round((servicio.progreso ?? 0) * 100)}
                  >
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${Math.round((servicio.progreso ?? 0) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-[12.5px] text-ink-2">
              Calculado con los intervalos que cargó el taller y el último servicio registrado de tu vehículo.
            </p>
          </>
        ))}
    </section>
  );
}

/** Invitación al asistente (violeta de IA, chip propio): lleva al chat; no manda nada por su cuenta. */
function InvitacionAlAsistente() {
  return (
    <section
      aria-labelledby="titulo-asistente"
      className="borde-ia flex flex-col rounded-panel bg-surface p-6"
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-compacto bg-ai text-white">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <h2 id="titulo-asistente" className="font-display text-[18px] font-semibold text-ai-ink">
          Asistente MechClinic
        </h2>
      </div>
      <p className="mt-4 text-[14px] leading-relaxed text-ink-2">
        Contale qué le pasa a tu auto y te ayudo a sacar turno, o preguntame por el historial de tu vehículo.
      </p>
      <ul className="mt-4 mb-5 flex flex-col gap-2.5">
        {SUGERENCIAS.map((sugerencia) => (
          <li key={sugerencia}>
            <Link
              to="/cliente/asistente"
              className="flex min-h-11 items-center rounded-control border border-ai-soft-2 px-4 text-[14px] text-ai-ink transition-colors hover:bg-ai-soft-2"
            >
              {sugerencia}
            </Link>
          </li>
        ))}
      </ul>
      <Button variant="ai" size="lg" className="mt-auto" asChild>
        <Link to="/cliente/asistente">
          <Sparkles className="size-4" aria-hidden="true" />
          Abrir el asistente
        </Link>
      </Button>
    </section>
  );
}

/** Mi panel (escritorio, app/panel-cliente.png): la orden en curso o el próximo turno, y lo que viene. */
export function PanelCliente() {
  const ordenes = useMisOrdenes();
  const turnos = useTurnosProximos();

  if (ordenes.isError || turnos.isError) {
    const error = ordenes.error ?? turnos.error;
    return (
      <EstadoError
        titulo="No pudimos cargar tu panel"
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => {
          ordenes.refetch();
          turnos.refetch();
        }}
      />
    );
  }
  if (!ordenes.data || !turnos.data) return <CargandoPanelCliente />;

  const abiertas = ordenes.data.filter((o) => !ESTADOS_CERRADOS.includes(o.estadoVisible));
  // Primero la que espera la respuesta del cliente: es la que pide una acción suya.
  const ordenActiva = abiertas.find((o) => o.estadoVisible === 'PRESUPUESTADO') ?? abiertas[0];
  const turno = turnos.data[0];
  const vehiculoId = ordenActiva?.vehiculo.id ?? turno?.vehiculo.id;

  if (!ordenActiva && !turno) {
    return (
      <EstadoVacio
        icono={CarFront}
        titulo="Todavía no hay novedades"
        texto="Cuando tengas un presupuesto para revisar o un turno próximo, lo vas a ver acá."
        acciones={
          <>
            <Button asChild>
              <Link to="/cliente/asistente">Hablar con el asistente</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/cliente/vehiculos">Ver mis vehículos</Link>
            </Button>
          </>
        }
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {ordenActiva ? <OrdenActiva orden={ordenActiva} /> : turno && <ProximoTurno turno={turno} />}
      <div className="grid gap-4 lg:grid-cols-2">
        {vehiculoId !== undefined && <ProximosServicios vehiculoId={vehiculoId} />}
        <InvitacionAlAsistente />
      </div>
    </div>
  );
}
