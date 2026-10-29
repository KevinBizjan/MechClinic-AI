import type { EstadoVisibleOT, OrdenTrabajoDTO } from '@taller/shared';
import { ESTADOS_VISIBLES_OT } from '@taller/shared';
import { ClipboardList } from 'lucide-react';
import { Link } from 'react-router';
import { EstadoOtBadge } from '@/components/EstadoOtBadge';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorApi } from '@/lib/http';
import { useMisOrdenes } from '../api';

// Los 6 pasos del camino feliz (docs/03 ADR-017); CANCELADA y RECHAZADO son ramas sin lugar en la barra.
const PASOS: EstadoVisibleOT[] = ESTADOS_VISIBLES_OT.filter(
  (estado) => estado !== 'CANCELADA' && estado !== 'RECHAZADO',
);

const COLOR_PASO: Record<EstadoVisibleOT, string> = {
  BORRADOR: 'bg-ot-borrador-punto',
  PRESUPUESTADO: 'bg-ot-presupuestado-punto',
  EN_REPARACION: 'bg-ot-reparacion-punto',
  ESPERA_REPUESTOS: 'bg-ot-repuestos-punto',
  FINALIZADO: 'bg-ot-finalizado-punto',
  ENTREGADO: 'bg-ot-entregado-punto',
  CANCELADA: 'bg-ot-borrador-punto',
  RECHAZADO: 'bg-ot-borrador-punto',
};

/** Barra de 6 segmentos (movil/m-ordenes.png): llenos hasta el paso actual, grises el resto. */
function BarraProgresoOt({ estado }: { estado: EstadoVisibleOT }) {
  const indiceActual = PASOS.indexOf(estado);
  if (indiceActual === -1) return null;
  return (
    <div className="flex gap-1" aria-hidden="true">
      {PASOS.map((paso, i) => (
        <span
          key={paso}
          className={`h-1.5 flex-1 rounded-full ${i <= indiceActual ? COLOR_PASO[estado] : 'bg-line'}`}
        />
      ))}
    </div>
  );
}

function CargandoMisOrdenes() {
  return (
    <EstadoCargando etiqueta="Cargando tus órdenes">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">
        <Skeleton className="h-7 w-[150px]" />
        <Skeleton className="h-[150px]" />
        <Skeleton className="h-[150px]" />
      </div>
    </EstadoCargando>
  );
}

function TarjetaMiOrden({ orden }: { orden: OrdenTrabajoDTO }) {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[13px] font-semibold text-ink-2">
          OT-{String(orden.id).padStart(6, '0')}
        </span>
        <EstadoOtBadge estado={orden.estadoVisible} />
      </div>
      <div className="flex items-center gap-2">
        <PatenteBadge patente={orden.vehiculo.patente} />
        <p className="truncate text-[13px] text-ink-2">{orden.diagnostico ?? orden.motivoIngreso}</p>
      </div>
      <BarraProgresoOt estado={orden.estadoVisible} />
      {orden.presupuestoVigenteId !== null && (
        <Button asChild className="w-full">
          <Link to={`/cliente/presupuestos/${orden.presupuestoVigenteId}`}>Ver presupuesto</Link>
        </Button>
      )}
    </div>
  );
}

/** /cliente/ordenes (M5-P8, movil/m-ordenes.png): las órdenes y presupuestos del cliente; el servicio ya las filtra por dueño. */
export function PaginaMisOrdenes() {
  const ordenes = useMisOrdenes();

  if (ordenes.isError) {
    return (
      <EstadoError
        titulo="No pudimos cargar tus órdenes"
        texto="La lista no llegó. Probá de nuevo en un momento."
        code={ordenes.error instanceof ErrorApi ? ordenes.error.code : 'ERROR_INESPERADO'}
        requestId={ordenes.error instanceof ErrorApi ? ordenes.error.requestId : null}
        onReintentar={() => ordenes.refetch()}
      />
    );
  }
  if (!ordenes.data) return <CargandoMisOrdenes />;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">
      <h2 className="font-display text-[22px] font-semibold text-ink">Mis órdenes</h2>
      {ordenes.data.length === 0 ? (
        <EstadoVacio
          icono={ClipboardList}
          titulo="Todavía no tenés órdenes"
          texto="Cuando el taller reciba tu vehículo, la orden va a aparecer acá."
        />
      ) : (
        ordenes.data.map((orden) => <TarjetaMiOrden key={orden.id} orden={orden} />)
      )}
    </div>
  );
}
