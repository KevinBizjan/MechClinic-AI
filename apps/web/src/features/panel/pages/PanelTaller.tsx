import type { OrdenTrabajoDTO, Severidad, TurnoDTO } from '@taller/shared';
import { SEVERIDADES } from '@taller/shared';
import {
  CalendarClock,
  CheckCheck,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  LayoutDashboard,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { AiChip } from '@/components/AiChip';
import { EstadoOtBadge } from '@/components/EstadoOtBadge';
import { CargandoPanel } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Money } from '@/components/Money';
import { PatenteBadge } from '@/components/PatenteBadge';
import { CRITICIDAD_INFO } from '@/components/Semaforo';
import { Button } from '@/components/ui/button';
import { useConfirmarTurno, usePreReservasPendientes } from '@/features/agenda/api';
import { etiquetaDeInicio } from '@/features/agenda/components/PreReservasPendientes';
import { useTableroDeOrdenes } from '@/features/ordenes/api';
import { sumarMontos } from '@/lib/dinero';
import { formatearVencimiento, hoyEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { usePresupuestosEnEspera } from '../api';

const EN_EL_TALLER_MAX = 5;

function KpiCard({
  icono: Icono,
  cantidad,
  unidad,
  titulo,
  detalle,
  chip,
}: {
  icono: typeof CalendarClock;
  cantidad: number;
  unidad: string;
  titulo: string;
  detalle: string;
  chip?: ReactNode;
}) {
  return (
    <div className="flex flex-col rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between">
        <span className="grid size-10 place-items-center rounded-control bg-surface-2 text-ink-2">
          <Icono className="size-5" aria-hidden="true" />
        </span>
        {chip}
      </div>
      <p className="mt-4 flex items-baseline gap-2">
        <span className="font-display text-[34px] leading-none font-semibold text-ink">{cantidad}</span>
        <span className="text-[14px] text-ink-2">{unidad}</span>
      </p>
      <p className="mt-2 text-[14px] font-semibold text-ink">{titulo}</p>
      <p className="text-[13px] text-ink-2">{detalle}</p>
    </div>
  );
}

/** Cuatro segmentos: tantos llenos como pide la severidad (BAJA 1 … CRITICA 4); violeta, nunca el semáforo. */
function BarraSeveridad({ severidad }: { severidad: Severidad }) {
  const llenos = SEVERIDADES.indexOf(severidad) + 1;
  return (
    <div className="flex gap-1.5" aria-hidden="true">
      {SEVERIDADES.map((nivel, i) => (
        <span key={nivel} className={cn('h-1.5 flex-1 rounded-full', i < llenos ? 'bg-ai' : 'bg-line')} />
      ))}
    </div>
  );
}

function TriajeDelAsistente({
  turno,
  ahora,
  puedeConfirmar,
}: {
  turno: TurnoDTO;
  ahora: Date;
  puedeConfirmar: boolean;
}) {
  const confirmar = useConfirmarTurno();
  const hoy = hoyEnElTaller(ahora);
  const alConfirmar = () =>
    confirmar.mutate(turno.id, {
      onSuccess: () =>
        toast.success(`Turno de ${turno.vehiculo.patente} confirmado. Se le avisó al cliente.`),
      onError: (falla) => toast.error(mensajeDeError(falla)),
    });

  return (
    <section aria-labelledby="titulo-triaje" className="borde-ia flex flex-col rounded-panel bg-surface p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid size-8 place-items-center rounded-compacto bg-ai text-white">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <h2 id="titulo-triaje" className="font-display text-[17px] font-semibold text-ai-ink">
          Triaje del asistente · Nuevo
        </h2>
      </div>
      <p className="mt-4 flex items-center gap-2.5">
        <PatenteBadge patente={turno.vehiculo.patente} className="text-[13px]" />
        <span className="text-[14px] font-semibold text-ink">
          {turno.vehiculo.marca} {turno.vehiculo.modelo}
        </span>
      </p>
      <p className="mt-3 text-[14px] leading-relaxed text-ink">
        {turno.resumenTecnico ?? turno.motivo ?? 'El cliente no dejó un detalle.'}
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {turno.subsistema && (
          <span className="rounded-full bg-ai-soft-2 px-2.5 py-1 text-[11.5px] font-bold tracking-wide text-ai-ink uppercase">
            {turno.subsistema.nombre}
          </span>
        )}
        {turno.confianza !== null && (
          <span className="rounded-full border border-line px-2.5 py-1 text-[11.5px] font-semibold text-ink-2">
            Confianza {Math.round(turno.confianza * 100)} %
          </span>
        )}
      </div>
      {turno.severidad !== null && (
        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[12px]">
            <span className="text-ink-2">Severidad estimada</span>
            <span className="font-bold text-ai-ink">{turno.severidad}</span>
          </div>
          <BarraSeveridad severidad={turno.severidad} />
        </div>
      )}
      <p className="mt-3 text-[12px] text-ink-2">
        Pre-diagnóstico orientativo; el diagnóstico final lo realiza el mecánico.
      </p>
      <div className="mt-auto flex flex-col gap-3 pt-5">
        {turno.expiraEn && (
          <p className="flex items-center gap-1.5 text-[13px] text-ai-ink">
            <Clock className="size-4" aria-hidden="true" />
            La pre-reserva {formatearVencimiento(turno.expiraEn, ahora).toLowerCase()}
          </p>
        )}
        {puedeConfirmar ? (
          <Button variant="ai" size="lg" disabled={confirmar.isPending} onClick={alConfirmar}>
            <CheckCheck className="size-4" aria-hidden="true" />
            Confirmar turno de {etiquetaDeInicio(turno.inicio, hoy).toLowerCase()}
          </Button>
        ) : (
          <Button variant="outline" size="lg" asChild>
            <Link to="/taller/agenda">Ver en la agenda</Link>
          </Button>
        )}
      </div>
    </section>
  );
}

function EnElTallerAhora({ ordenes }: { ordenes: OrdenTrabajoDTO[] }) {
  const recientes = [...ordenes]
    .sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn))
    .slice(0, EN_EL_TALLER_MAX);
  return (
    <section
      aria-labelledby="titulo-en-el-taller"
      className="rounded-panel border border-line bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="titulo-en-el-taller" className="font-display text-[18px] font-semibold text-ink">
          En el taller ahora
        </h2>
        <Button variant="outline" size="sm" asChild>
          <Link to="/taller/ordenes">
            Ver tablero
            <ChevronRight className="size-4" aria-hidden="true" />
          </Link>
        </Button>
      </div>
      {recientes.length === 0 ? (
        <p className="py-10 text-center text-[13.5px] text-ink-2">No hay órdenes abiertas en este momento.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {recientes.map((orden) => (
            <li key={orden.id}>
              <Link
                to="/taller/ordenes"
                className="flex min-h-14 items-center gap-3 py-3 transition-colors hover:bg-hover-fantasma"
                aria-label={`Abrir el tablero: ${orden.vehiculo.patente}, ${orden.vehiculo.marca} ${orden.vehiculo.modelo}`}
              >
                <PatenteBadge patente={orden.vehiculo.patente} className="shrink-0 text-[12px]" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-ink">
                    {orden.vehiculo.marca} {orden.vehiculo.modelo}
                  </span>
                  <span className="block truncate text-[12.5px] text-ink-2">
                    OT-{String(orden.id).padStart(6, '0')} · {orden.diagnostico ?? orden.motivoIngreso}
                  </span>
                </span>
                <span
                  className={cn(
                    'hidden size-7 shrink-0 place-items-center rounded-full sm:grid',
                    orden.mecanicoId !== null
                      ? 'bg-hover-fantasma text-ink-2'
                      : 'border border-dashed border-line-input',
                  )}
                  title={orden.mecanicoId !== null ? 'Tiene mecánico asignado' : 'Sin mecánico asignado'}
                >
                  {orden.mecanicoId !== null && <Wrench className="size-3.5" aria-hidden="true" />}
                </span>
                <EstadoOtBadge estado={orden.estadoVisible} className="shrink-0" />
                <ChevronRight className="size-4 shrink-0 text-ink-3" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PresupuestosEsperando({ ordenes }: { ordenes: OrdenTrabajoDTO[] }) {
  const ids = ordenes.flatMap((ot) => (ot.presupuestoVigenteId !== null ? [ot.presupuestoVigenteId] : []));
  const detalles = usePresupuestosEnEspera(ids);
  const totales = detalles.flatMap((d) => (d.data ? [d.data.totales] : []));
  const rojo = sumarMontos(totales.map((t) => t.totalRojo));
  const amarillo = sumarMontos(totales.map((t) => t.totalAmarillo));
  const verde = sumarMontos(totales.map((t) => t.totalVerde));
  const total = sumarMontos(totales.map((t) => t.totalGeneral));
  const hayMonto = Number(total) > 0;
  const partes = [
    { criticidad: 'ROJO', monto: rojo },
    { criticidad: 'AMARILLO', monto: amarillo },
    { criticidad: 'VERDE', monto: verde },
  ] as const;

  return (
    <section
      aria-labelledby="titulo-presupuestos"
      className="rounded-panel border border-line bg-surface p-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="titulo-presupuestos" className="font-display text-[18px] font-semibold text-ink">
          Presupuestos emitidos, esperando respuesta
        </h2>
        {hayMonto && <Money value={total} className="text-[15px] font-semibold text-ink" />}
      </div>
      {!hayMonto ? (
        <p className="mt-3 text-[13.5px] text-ink-2">
          Ningún presupuesto está esperando la respuesta de un cliente.
        </p>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className="flex h-3 items-center gap-1.5" aria-hidden="true">
            {partes
              .filter((p) => Number(p.monto) > 0)
              .map((p) => (
                <span
                  key={p.criticidad}
                  className={cn('h-full rounded-full', CRITICIDAD_INFO[p.criticidad].fondoSolido)}
                  style={{ flexGrow: Number(p.monto) }}
                />
              ))}
          </div>
          <dl className="grid grid-cols-3 gap-3">
            {partes.map((p) => (
              <div key={p.criticidad}>
                <dt
                  className={cn(
                    'flex items-center gap-1.5 text-[13px] font-semibold',
                    CRITICIDAD_INFO[p.criticidad].textoSuave,
                  )}
                >
                  <span
                    className={cn('size-2.5 rounded-full', CRITICIDAD_INFO[p.criticidad].punto)}
                    aria-hidden="true"
                  />
                  {CRITICIDAD_INFO[p.criticidad].etiqueta}
                </dt>
                <dd>
                  <Money value={p.monto} className="text-[13px] text-ink-2" />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

/** Panel del taller (app/panel-taller.png, estados/panel-*): resumen del día con las listas que ya tiene la API. */
export function PanelTaller() {
  const usuario = useUsuarioActual();
  const preReservas = usePreReservasPendientes();
  const ordenes = useTableroDeOrdenes(null);
  const ahora = new Date();

  if (preReservas.isError || ordenes.isError) {
    const error = preReservas.error ?? ordenes.error;
    return (
      <EstadoError
        titulo="No pudimos cargar el panel"
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => {
          preReservas.refetch();
          ordenes.refetch();
        }}
      />
    );
  }
  if (!preReservas.data || !ordenes.data) return <CargandoPanel />;

  const abiertas = ordenes.data;
  if (preReservas.data.length === 0 && abiertas.length === 0) {
    return (
      <EstadoVacio
        icono={LayoutDashboard}
        titulo="Todavía no hay actividad hoy"
        texto="Cuando ingrese un vehículo o el asistente cree una pre-reserva, lo vas a ver acá."
        acciones={
          <Button asChild>
            <Link to="/taller/ordenes">Ir al tablero de órdenes</Link>
          </Button>
        }
      />
    );
  }

  const esperaRepuestos = abiertas.filter((ot) => ot.estadoVisible === 'ESPERA_REPUESTOS').length;
  const presupuestadas = abiertas.filter((ot) => ot.estadoVisible === 'PRESUPUESTADO');
  const finalizadas = abiertas.filter((ot) => ot.estadoVisible === 'FINALIZADO');
  const proxima = preReservas.data
    .flatMap((t) => (t.expiraEn ? [t.expiraEn] : []))
    .sort()
    .at(0);
  const triaje = preReservas.data.find((t) => t.origen === 'AGENTE_IA' && t.triajeId !== null);
  const hayDelAsistente = preReservas.data.some((t) => t.origen === 'AGENTE_IA');
  const primeraFinalizada = finalizadas[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <KpiCard
          icono={CalendarClock}
          cantidad={preReservas.data.length}
          unidad="pre-reservas"
          titulo="Por confirmar"
          detalle={
            proxima ? `La próxima ${formatearVencimiento(proxima, ahora).toLowerCase()}` : 'Ninguna pendiente'
          }
          chip={hayDelAsistente ? <AiChip etiqueta="vía IA" /> : undefined}
        />
        <KpiCard
          icono={ClipboardList}
          cantidad={abiertas.length}
          unidad="órdenes"
          titulo="Abiertas en el tablero"
          detalle={
            esperaRepuestos > 0
              ? `${esperaRepuestos} en espera de repuestos`
              : 'Ninguna en espera de repuestos'
          }
        />
        <KpiCard
          icono={FileText}
          cantidad={presupuestadas.length}
          unidad="presupuestos"
          titulo="Esperando al cliente"
          detalle="Emitidos, sin respuesta todavía"
        />
        <KpiCard
          icono={CheckCheck}
          cantidad={finalizadas.length}
          unidad="para entregar"
          titulo="Finalizados"
          detalle={
            primeraFinalizada
              ? `${primeraFinalizada.vehiculo.marca} ${primeraFinalizada.vehiculo.modelo} · ${primeraFinalizada.vehiculo.patente}`
              : 'Ninguno por entregar'
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <EnElTallerAhora ordenes={abiertas} />
        {triaje ? (
          <TriajeDelAsistente turno={triaje} ahora={ahora} puedeConfirmar={usuario.rol === 'ADMIN'} />
        ) : (
          <section className="flex flex-col items-center justify-center rounded-panel border border-line bg-surface p-5 text-center">
            <span className="grid size-10 place-items-center rounded-control bg-ai-soft-2 text-ai-ink">
              <Sparkles className="size-5" aria-hidden="true" />
            </span>
            <h2 className="mt-3 font-display text-[16px] font-semibold text-ink">Sin triajes nuevos</h2>
            <p className="mt-1 text-[13px] text-ink-2">
              Cuando un cliente use el asistente para sacar turno, el informe aparece acá.
            </p>
          </section>
        )}
      </div>

      <PresupuestosEsperando ordenes={presupuestadas} />
    </div>
  );
}
