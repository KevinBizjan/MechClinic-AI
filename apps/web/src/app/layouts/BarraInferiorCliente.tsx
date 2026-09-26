import { NavLink } from 'react-router';
import { cn } from '@/lib/utils';
import { BARRA_INFERIOR_CLIENTE } from '../navegacion';

/** Barra inferior del cliente en móvil (design-tokens §8): 5 entradas, la activa sobre `brand-soft`. */
export function BarraInferiorCliente() {
  return (
    <nav
      aria-label="Secciones"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="grid h-[68px] grid-cols-5">
        {BARRA_INFERIOR_CLIENTE.map(({ etiqueta, ruta, icono: Icono, ia }) => (
          <li key={ruta} className="flex">
            <NavLink
              to={ruta}
              className={({ isActive }) =>
                cn(
                  'flex flex-1 flex-col items-center justify-center gap-1 text-[11px]',
                  isActive ? 'font-semibold text-brand-ink' : 'text-ink-2',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <span
                    className={cn(
                      'grid h-[30px] w-[52px] place-items-center rounded-full transition-colors',
                      isActive && 'bg-brand-soft',
                    )}
                  >
                    <Icono className={cn('size-[22px]', ia && 'text-ai')} aria-hidden="true" />
                  </span>
                  {etiqueta}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
