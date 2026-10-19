import { ChevronLeft } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { Logo } from '@/components/Logo';
import { CampanaDeAvisos } from '@/features/notificaciones/components/CampanaDeAvisos';
import { BuscadorPatenteHeader } from '@/features/vehiculos/components/BuscadorPatenteHeader';
import { useUsuarioActual } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { INICIO_POR_ROL } from '../navegacion';
import { BarraInferiorCliente } from './BarraInferiorCliente';
import { MenuLateral } from './MenuLateral';
import { MenuMovil } from './MenuMovil';
import { useTituloDeRuta } from './titulo-de-ruta';

/**
 * Marco único parametrizado por el rol de la sesión (design-tokens §6): un ADMIN ve su menú también en
 * /taller/*. Menú lateral de 248 px y barra de 64 px en escritorio; en móvil, cabecera de 56 px con
 * hamburguesa (taller y admin) o barra inferior (cliente).
 */
export function MarcoApp() {
  const { rol } = useUsuarioActual();
  const titulo = useTituloDeRuta();
  const esCliente = rol === 'CLIENTE';

  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      <MenuLateral rol={rol} />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* A la derecha, el buscador de patente del taller y la campana de avisos; el asistente (M7) se suma entre ambos. */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-4 lg:h-16 lg:px-7">
          <div className="lg:hidden">
            {titulo?.volver ? (
              <Link
                to={titulo.volver}
                aria-label="Volver"
                className="-ml-2 grid size-11 place-items-center rounded-control text-ink hover:bg-hover-fantasma"
              >
                <ChevronLeft className="size-6" aria-hidden="true" />
              </Link>
            ) : esCliente ? (
              <NavLink
                to={INICIO_POR_ROL[rol]}
                aria-label="Ir al inicio"
                className="-ml-1.5 grid size-11 place-items-center rounded-control"
              >
                <Logo variante="icono" />
              </NavLink>
            ) : (
              <MenuMovil rol={rol} />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold text-ink lg:text-xl">
              {titulo?.titulo}
            </h1>
            {titulo?.subtitulo && (
              <p className="hidden truncate text-[13px] text-ink-2 lg:block">{titulo.subtitulo}</p>
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {(rol === 'ADMIN' || rol === 'MECANICO') && <BuscadorPatenteHeader />}
            <CampanaDeAvisos />
          </div>
        </header>
        <main className={cn('flex-1 px-4 py-4 lg:px-7 lg:py-6', esCliente && 'pb-24 lg:pb-6')}>
          <Outlet />
        </main>
      </div>
      {esCliente && <BarraInferiorCliente />}
    </div>
  );
}
