import { NavLink, Outlet } from 'react-router';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';
import { INICIO_POR_ROL } from '../navegacion';
import { useRolDelMarco } from '../rol-del-marco';
import { BarraInferiorCliente } from './BarraInferiorCliente';
import { MenuLateral } from './MenuLateral';
import { MenuMovil } from './MenuMovil';
import { useTituloDeRuta } from './titulo-de-ruta';

/**
 * Marco único parametrizado por rol (design-tokens §6): menú lateral de 248 px y barra de 64 px en escritorio;
 * en móvil, cabecera de 56 px con hamburguesa (taller y admin) o barra inferior (cliente).
 */
export function MarcoApp() {
  const rol = useRolDelMarco();
  const titulo = useTituloDeRuta();
  const esCliente = rol === 'CLIENTE';

  return (
    <div className="min-h-dvh bg-canvas lg:flex">
      <MenuLateral rol={rol} />
      <div className="flex min-w-0 flex-1 flex-col">
        {/* El espacio de la derecha queda reservado: buscador (M3-P5), asistente (M7) y campana (M4-P8). */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface px-4 lg:h-16 lg:px-7">
          {esCliente ? (
            <NavLink to={INICIO_POR_ROL[rol]} aria-label="Ir al inicio" className="rounded-control lg:hidden">
              <Logo variante="icono" />
            </NavLink>
          ) : (
            <div className="lg:hidden">
              <MenuMovil rol={rol} />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-semibold text-ink lg:text-xl">
              {titulo?.titulo}
            </h1>
            {titulo?.subtitulo && (
              <p className="hidden truncate text-[13px] text-ink-2 lg:block">{titulo.subtitulo}</p>
            )}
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
