import type { ItemHistorialDTO, ServicioHistorialDTO } from '@taller/shared';
import { Camera, ChevronDown, Pencil } from 'lucide-react';
import { useId } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { codigoDeOt, ETIQUETA_TIPO_ITEM, formatearFechaDeInstante, formatearKm } from '../formato';
import { BadgeGarantia } from './BadgeGarantia';
import { GaleriaFotos } from './GaleriaFotos';

interface TarjetaServicioProps {
  servicio: ServicioHistorialDTO;
  expandida: boolean;
  onAlternar: () => void;
  /** Un CLIENTE ve "realizado por el taller" (movil/m-historial.png); el taller, el nombre del responsable. */
  esCliente: boolean;
  /** Sólo el ADMIN agrega notas de corrección (H-3). */
  onAgregarNota?: (item: ItemHistorialDTO) => void;
  onActualizar: () => void;
}

const nombreDe = (persona: { nombre: string; apellido: string | null }) =>
  `${persona.nombre} ${persona.apellido ?? ''}`.trim();

function ItemDeTrabajo({
  item,
  onAgregarNota,
  onActualizar,
}: {
  item: ItemHistorialDTO;
  onAgregarNota?: (() => void) | undefined;
  onActualizar: () => void;
}) {
  return (
    <li className="border-b border-line-soft py-3 last:border-b-0">
      <div className="flex items-start justify-between gap-3">
        <p className="min-w-0 text-[14px] font-medium text-ink">{item.descripcion}</p>
        <p className="shrink-0 text-[13px] text-ink-2">
          {ETIQUETA_TIPO_ITEM[item.tipo]}
          <span className="ml-3 font-mono text-ink">
            {Number(item.cantidad).toLocaleString('es-AR')}
            {item.tipo === 'MANO_OBRA' ? ' h' : ''}
          </span>
        </p>
      </div>
      {item.garantia && (
        <div className="mt-1.5">
          <BadgeGarantia
            estado={item.garantia.estado}
            venceEl={item.garantia.venceEl}
            className="h-6 px-2.5 text-[12px]"
          />
        </div>
      )}
      {item.adjuntos.length > 0 && (
        <div className="mt-2.5">
          <GaleriaFotos fotos={item.adjuntos} descripcion={item.descripcion} onActualizar={onActualizar} />
        </div>
      )}
      {/* H-3: las correcciones se leen junto al original; el texto original nunca se reemplaza. */}
      {item.notasCorreccion.map((nota) => (
        <p
          key={nota.id}
          className="mt-2.5 rounded-control border border-line bg-surface-2 px-3 py-2 text-[13px] leading-snug text-ink-2"
        >
          <span className="font-semibold text-ink">
            Nota de corrección · {formatearFechaDeInstante(nota.creadoEn)}:
          </span>{' '}
          {nota.texto}
        </p>
      ))}
      {onAgregarNota && (
        <Button type="button" variant="ghost" size="sm" className="mt-1.5 -ml-2" onClick={onAgregarNota}>
          <Pencil aria-hidden="true" />
          Agregar nota de corrección
        </Button>
      )}
    </li>
  );
}

/**
 * Un servicio (OT entregada) de la cronología (app/historial.png, movil/m-historial.png): fecha y km, título, orden
 * y responsable, garantía, y al expandir los trabajos agrupados por subsistema, las fotos y las notas de corrección.
 */
export function TarjetaServicio({
  servicio,
  expandida,
  onAlternar,
  esCliente,
  onAgregarNota,
  onActualizar,
}: TarjetaServicioProps) {
  const idDetalle = useId();
  const fecha = formatearFechaDeInstante(servicio.entregadoEn);
  const responsable = esCliente
    ? 'realizado por el taller'
    : servicio.responsable
      ? nombreDe(servicio.responsable)
      : null;

  return (
    <article
      className={cn(
        'rounded-card border transition-colors',
        expandida ? 'border-line bg-surface-2' : 'border-transparent bg-surface',
      )}
    >
      <button
        type="button"
        onClick={onAlternar}
        aria-expanded={expandida}
        aria-controls={idDetalle}
        className="flex min-h-[44px] w-full items-start gap-4 rounded-card px-4 py-4 text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
      >
        <div className="w-[96px] shrink-0">
          <p className="font-mono text-[14px] font-semibold text-ink">{fecha}</p>
          <p className="mt-0.5 text-[12.5px] text-ink-2">{formatearKm(servicio.kmIngreso)}</p>
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[15.5px] leading-snug font-semibold text-ink">
            {servicio.motivoIngreso}
          </h3>
          <p className="mt-0.5 text-[13px] text-ink-2">
            <span className="font-mono">{codigoDeOt(servicio.otId)}</span>
            {responsable && ` · ${responsable}`}
          </p>
        </div>
        {servicio.garantia && (
          <BadgeGarantia
            estado={servicio.garantia.estado}
            venceEl={servicio.garantia.venceEl}
            className="hidden sm:inline-flex"
          />
        )}
        <ChevronDown
          className={cn(
            'mt-1 size-[18px] shrink-0 text-ink-2 transition-transform',
            expandida && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>

      {servicio.garantia && (
        <div className="px-4 pb-3 sm:hidden">
          <BadgeGarantia estado={servicio.garantia.estado} venceEl={servicio.garantia.venceEl} corto />
        </div>
      )}

      <div id={idDetalle} hidden={!expandida} className="px-4 pb-4">
        {servicio.trabajos.map((trabajo) => (
          <section key={trabajo.subsistema.id} aria-label={trabajo.subsistema.nombre} className="mt-1">
            <h4 className="border-t border-line pt-3 text-[11.5px] font-bold tracking-[.08em] text-ink-2 uppercase">
              {trabajo.subsistema.nombre}
            </h4>
            <ul>
              {trabajo.items.map((item) => (
                <ItemDeTrabajo
                  key={item.id}
                  item={item}
                  onAgregarNota={onAgregarNota && (() => onAgregarNota(item))}
                  onActualizar={onActualizar}
                />
              ))}
            </ul>
          </section>
        ))}
        <div className="mt-2 flex flex-wrap items-center gap-2.5 text-[13px] text-ink-2">
          {servicio.totalAdjuntos > 0 && (
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-column px-3 font-medium">
              <Camera className="size-3.5" aria-hidden="true" />
              {servicio.totalAdjuntos} {servicio.totalAdjuntos === 1 ? 'foto adjunta' : 'fotos adjuntas'}
            </span>
          )}
          {servicio.diagnostico && <p className="min-w-0 flex-1 leading-snug">{servicio.diagnostico}</p>}
        </div>
        {servicio.observaciones && (
          <p className="mt-2 text-[13px] leading-snug text-ink-2">
            <span className="font-semibold text-ink">Observaciones:</span> {servicio.observaciones}
          </p>
        )}
      </div>
    </article>
  );
}
