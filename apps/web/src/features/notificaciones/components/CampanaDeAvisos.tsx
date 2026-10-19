import { Bell } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';
import { useNotificaciones } from '../api';
import { ListaDeAvisos } from './ListaDeAvisos';

const CLASES_DEL_BOTON =
  'relative grid size-11 shrink-0 place-items-center rounded-control border border-line-input bg-surface text-ink transition-colors duration-150 hover:bg-canvas';

/**
 * Campana del header (design-tokens §8, marco/marco-notificaciones.png): el punto azul avisa que hay algo sin
 * leer. En escritorio abre la lista en un panel; en el celular lleva a la pantalla de avisos.
 */
export function CampanaDeAvisos({ className }: { className?: string }) {
  const movil = useMediaQuery(CONSULTA_MOVIL);
  const [abierta, setAbierta] = useState(false);
  const noLeidas = useNotificaciones().data?.meta.noLeidas ?? 0;
  const etiqueta = noLeidas > 0 ? `Notificaciones, ${noLeidas} sin leer` : 'Notificaciones';
  const icono = (
    <>
      <Bell className="size-5" aria-hidden="true" />
      {noLeidas > 0 && (
        <span
          aria-hidden="true"
          className="absolute top-2.5 right-3 size-2 rounded-full bg-brand ring-2 ring-surface"
        />
      )}
    </>
  );

  if (movil) {
    return (
      <Link to="/avisos" aria-label={etiqueta} className={cn(CLASES_DEL_BOTON, className)}>
        {icono}
      </Link>
    );
  }
  return (
    <Popover open={abierta} onOpenChange={setAbierta}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={etiqueta} className={cn(CLASES_DEL_BOTON, className)}>
          {icono}
        </button>
      </PopoverTrigger>
      <PopoverContent className="max-h-[calc(100dvh-5rem)] w-[388px] max-w-[calc(100vw-2rem)] overflow-y-auto p-0">
        <ListaDeAvisos variante="panel" limite={5} onNavegar={() => setAbierta(false)} />
      </PopoverContent>
    </Popover>
  );
}
