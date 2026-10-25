import { Car, ClipboardList, Download, Plus, Sparkles } from 'lucide-react';
import { useParams } from 'react-router';
import { EstadoPresupuestoBadge } from '@/components/EstadoPresupuestoBadge';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Money } from '@/components/Money';
import { Semaforo } from '@/components/Semaforo';
import { Button } from '@/components/ui/button';

// Totales en cero: cáscara visual sin conexión a la API todavía (se cablea en el siguiente paso de M5-P7).
const TOTAL_CERO = '0.00';

/**
 * /taller/presupuestos/:id (M5-P7, app/presupuesto-borrador.png): editor de presupuesto dentro del detalle de
 * la OT. Por ahora, sólo la cáscara visual: renglones vacíos, totales en cero y el panel de triaje IA como
 * placeholder (se completa en M7-P6).
 */
export function PaginaPresupuesto() {
  const { id } = useParams();

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[1fr_352px] lg:items-start lg:gap-5">
      <div className="flex min-w-0 flex-col gap-4">
        {/* Cabecera: datos reales del vehículo y de la OT se suman cuando este presupuesto se conecte a la API. */}
        <div className="rounded-card border border-line bg-surface p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <span
                className="grid size-11 shrink-0 place-items-center rounded-control bg-ink text-white"
                aria-hidden="true"
              >
                <Car className="size-5" />
              </span>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-xl font-semibold text-ink">Presupuesto #{id}</h1>
                  <EstadoPresupuestoBadge estado="BORRADOR" />
                </div>
                <p className="mt-1 text-[13px] text-ink-2">
                  Borrador en edición. Cada renglón necesita una criticidad y al menos un ítem antes de poder
                  emitirse.
                </p>
              </div>
            </div>
            <Button type="button" variant="outline" disabled title="La descarga de PDF se habilita en M5-P9">
              <Download className="size-4" aria-hidden="true" />
              PDF
            </Button>
          </div>
        </div>

        {/* Renglones: tabla vacía hasta que el editor se conecte a GET /presupuestos/:id. */}
        <div className="rounded-card border border-line bg-surface">
          <EstadoVacio
            icono={ClipboardList}
            titulo="Todavía no hay renglones cargados"
            texto="Agregá un renglón con su criticidad y sus ítems (repuestos del catálogo, un ítem libre o mano de obra) para empezar a armar el presupuesto."
            acciones={
              <Button type="button" disabled title="La carga de renglones se habilita en el siguiente paso">
                <Plus className="size-4" aria-hidden="true" />
                Agregar renglón
              </Button>
            }
          />
        </div>
      </div>

      <div className="flex flex-col gap-4">
        {/* Panel lateral reservado para el informe de triaje del asistente (placeholder, se completa en M7-P6). */}
        <div className="borde-ia rounded-panel bg-ai-soft-3 p-5">
          <div className="flex items-center gap-2 text-ai-titulo">
            <Sparkles className="size-[18px]" aria-hidden="true" />
            <p className="font-display text-[15px] font-semibold">Triaje del asistente</p>
          </div>
          <p className="mt-3 text-[13.5px] leading-relaxed text-ai-ink">
            El informe de triaje del asistente de IA se va a mostrar acá cuando esté habilitado (M7-P6). El
            asistente no propone ítems ni criticidad: eso lo decide siempre el mecánico.
          </p>
        </div>

        {/* Totales: vista previa en cero hasta que haya renglones cargados (vista previa local, PR-5). */}
        <div className="rounded-card border border-line bg-surface p-5">
          <p className="text-[13px] text-ink-2">Total del presupuesto</p>
          <Money value={TOTAL_CERO} className="mt-1 block text-[28px] font-semibold text-ink" />

          <div className="mt-4 flex h-2 overflow-hidden rounded-full bg-line-soft" aria-hidden="true" />

          <dl className="mt-4 flex flex-col gap-2 border-t border-line-soft pt-4">
            {(['ROJO', 'AMARILLO', 'VERDE'] as const).map((criticidad) => (
              <div key={criticidad} className="flex items-center justify-between gap-2">
                <dt>
                  <Semaforo criticidad={criticidad} />
                </dt>
                <dd>
                  <Money value={TOTAL_CERO} className="text-[13.5px] text-ink" />
                </dd>
              </div>
            ))}
          </dl>

          <dl className="mt-4 flex flex-col gap-2 border-t border-line-soft pt-4 text-[13.5px]">
            <div className="flex items-center justify-between gap-2 text-ink-2">
              <dt>Repuestos</dt>
              <dd>
                <Money value={TOTAL_CERO} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 text-ink-2">
              <dt>Mano de obra</dt>
              <dd>
                <Money value={TOTAL_CERO} />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2 font-semibold text-ink">
              <dt>Total aprobado</dt>
              <dd>
                <Money value={TOTAL_CERO} />
              </dd>
            </div>
          </dl>

          <p className="mt-4 text-[12px] leading-relaxed text-ink-2">
            Precios con IVA incluido. Los subtotales y totales se calculan en el servidor.
          </p>

          <Button
            type="button"
            className="mt-5 w-full"
            disabled
            title="Agregá al menos un renglón con criticidad e ítems para poder emitir"
          >
            Emitir presupuesto
          </Button>
        </div>
      </div>
    </div>
  );
}
