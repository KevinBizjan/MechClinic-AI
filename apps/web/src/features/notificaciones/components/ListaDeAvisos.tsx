import type { NotificacionDTO } from '@taller/shared';
import { BellOff } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatearTiempoRelativo } from '@/lib/fechas';
import { ErrorApi } from '@/lib/http';
import { useAhora } from '@/lib/use-ahora';
import { cn } from '@/lib/utils';
import {
  REFRESCO_DE_AVISOS_SEGUNDOS,
  useLeerNotificacion,
  useLeerTodasLasNotificaciones,
  useNotificaciones,
} from '../api';

interface ListaDeAvisosProps {
  /** `panel`: todo dentro de una superficie, como en la campana. `pagina`: título y pie sobre el fondo, la lista en una tarjeta. */
  variante: 'panel' | 'pagina';
  /** Se llama al abrir un aviso que lleva a otra pantalla: el panel de la campana se cierra. */
  onNavegar?: () => void;
  /** Cuántos avisos muestra; si hay más, ofrece ver todos en su pantalla. */
  limite?: number;
}

/** La lista de notificaciones de movil/m-avisos.png y marco/marco-notificaciones.png, con "Marcar todas como leídas". */
export function ListaDeAvisos({ variante, onNavegar, limite }: ListaDeAvisosProps) {
  const navegar = useNavigate();
  const ahora = useAhora();
  const avisos = useNotificaciones();
  const leer = useLeerNotificacion();
  const leerTodas = useLeerTodasLasNotificaciones();
  const noLeidas = avisos.data?.meta.noLeidas ?? 0;
  const enPanel = variante === 'panel';

  const abrir = (aviso: NotificacionDTO) => {
    if (aviso.leidaEn === null) leer.mutate(aviso.id);
    if (aviso.ruta) {
      navegar(aviso.ruta);
      onNavegar?.();
    }
  };

  const encabezado = (
    <header className={cn('flex items-center justify-between gap-3', enPanel ? 'px-5 pt-5 pb-3' : 'mb-3')}>
      <h2 className={cn('font-display font-semibold text-ink', enPanel ? 'text-lg' : 'text-xl')}>
        Notificaciones
      </h2>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="-mr-2 h-11 font-semibold text-ink-2 lg:h-9"
        disabled={noLeidas === 0 || leerTodas.isPending}
        onClick={() => leerTodas.mutate()}
      >
        Marcar todas como leídas
      </Button>
    </header>
  );

  let cuerpo: ReactNode;
  if (avisos.isPending) {
    cuerpo = (
      <div
        role="status"
        aria-busy="true"
        aria-label="Cargando las notificaciones"
        className="flex flex-col gap-3 p-5"
      >
        {['a', 'b', 'c'].map((clave) => (
          <Skeleton key={clave} className="h-14" />
        ))}
      </div>
    );
  } else if (avisos.isError) {
    cuerpo = (
      <div role="alert" className="flex flex-col items-start gap-3 p-5">
        <p className="text-[13.5px] text-ink-2">
          No pudimos cargar tus avisos
          {avisos.error instanceof ErrorApi && ` (${avisos.error.code})`}. No se perdió ninguno.
        </p>
        <Button type="button" size="sm" onClick={() => avisos.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  } else if (avisos.data.data.length === 0) {
    cuerpo = (
      <div className="flex flex-col items-center gap-2 px-5 pt-6 pb-8 text-center">
        <BellOff className="size-6 text-ink-3" aria-hidden="true" />
        <p className="text-[14px] font-semibold text-ink">No tenés avisos</p>
        <p className="text-[13px] text-ink-2">Cuando el taller te escriba, lo vas a ver acá.</p>
      </div>
    );
  } else {
    cuerpo = (
      <ul className="flex flex-col">
        {avisos.data.data.slice(0, limite).map((aviso) => {
          const sinLeer = aviso.leidaEn === null;
          return (
            <li key={aviso.id} className="border-t border-line-soft first:border-t-0">
              <button
                type="button"
                onClick={() => abrir(aviso)}
                className="grid min-h-14 w-full grid-cols-[14px_1fr_auto] items-start gap-x-3 px-5 py-3 text-left transition-colors hover:bg-surface-2"
              >
                <span
                  aria-hidden="true"
                  className={cn('mt-[7px] size-2 rounded-full', sinLeer ? 'bg-brand' : 'bg-transparent')}
                />
                <span className={cn('text-[14.5px] text-ink', sinLeer ? 'font-bold' : 'font-medium')}>
                  {aviso.titulo}
                  {sinLeer && <span className="sr-only"> (sin leer)</span>}
                </span>
                <span className="pt-0.5 text-[12px] whitespace-nowrap text-ink-3">
                  {formatearTiempoRelativo(aviso.creadoEn, ahora)}
                </span>
                <span />
                <span className="col-span-2 mt-0.5 text-[13px] leading-snug text-ink-2">{aviso.cuerpo}</span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  const hayMas = limite !== undefined && (avisos.data?.data.length ?? 0) > limite;
  const pie = (
    <div className={cn(enPanel && 'border-t border-line-soft')}>
      {hayMas && (
        <Link
          to="/avisos"
          onClick={onNavegar}
          className="flex min-h-11 items-center px-5 text-[13.5px] font-semibold text-brand"
        >
          Ver todos los avisos
        </Link>
      )}
      <p className={cn('text-[12px] text-ink-2', enPanel ? 'px-5 py-3' : 'mt-4 text-center')}>
        Se actualiza cada {REFRESCO_DE_AVISOS_SEGUNDOS} segundos.
      </p>
    </div>
  );

  if (enPanel) {
    return (
      <section aria-label="Notificaciones">
        {encabezado}
        {cuerpo}
        {pie}
      </section>
    );
  }
  return (
    <section aria-label="Notificaciones">
      {encabezado}
      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">{cuerpo}</div>
      {pie}
    </section>
  );
}
