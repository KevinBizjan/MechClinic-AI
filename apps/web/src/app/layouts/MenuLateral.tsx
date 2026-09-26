import type { RolUsuario } from '@taller/shared';
import { NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { cn } from '@/lib/utils';
import { DESCRIPCION_ROL, type EntradaMenu, INICIO_POR_ROL, MENU_POR_ROL } from '../navegacion';

export function ChipIa() {
  return (
    <span className="rounded-full bg-ai px-2 py-0.5 text-[10px] font-bold tracking-wide text-white">IA</span>
  );
}

/** Entrada del menú oscuro. `end`: el panel (/admin) no queda activo en /admin/usuarios. */
export function EnlaceMenu({ entrada, onNavegar }: { entrada: EntradaMenu; onNavegar?: () => void }) {
  const { icono: Icono } = entrada;
  return (
    <NavLink
      to={entrada.ruta}
      end
      onClick={onNavegar}
      className={({ isActive }) =>
        cn(
          'group flex min-h-11 items-center gap-3 rounded-control px-3 text-[15px] transition-colors duration-150',
          isActive
            ? 'bg-lateral-activo font-semibold text-white ring-1 ring-lateral-anillo'
            : 'text-lateral-texto hover:bg-lateral-hover hover:text-white',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icono
            className={cn('size-[18px]', entrada.ia ? 'text-ai-border' : isActive && 'text-lateral-icono')}
            aria-hidden="true"
          />
          <span className="flex-1">{entrada.etiqueta}</span>
          {entrada.ia && <ChipIa />}
        </>
      )}
    </NavLink>
  );
}

/** Tarjeta del pie del menú. Hasta M2-P5 no hay sesión: muestra sólo el rol. */
export function TarjetaUsuario({ rol }: { rol: RolUsuario }) {
  const descripcion = DESCRIPCION_ROL[rol];
  return (
    <div className="flex items-center gap-3 px-2 py-1">
      <span className="grid size-[34px] place-items-center rounded-full bg-lateral-activo text-[13px] font-bold text-white">
        {descripcion.charAt(0)}
      </span>
      <span className="text-sm font-semibold text-white">{descripcion}</span>
    </div>
  );
}

export function SeccionesMenu({
  rol,
  onNavegar,
  sinInicio = false,
}: {
  rol: RolUsuario;
  onNavegar?: () => void;
  /**
   * Versión del menú móvil (movil/m-menu.png): sin la entrada de inicio, porque el logo ya lleva ahí, y sin el
   * título de la primera sección.
   */
  sinInicio?: boolean;
}) {
  return (
    <>
      {MENU_POR_ROL[rol].map((seccion, indice) => (
        <div key={seccion.titulo} className="mt-5 first:mt-0">
          {!(sinInicio && indice === 0) && (
            <p className="mb-1.5 px-3 text-[11px] font-bold tracking-[.09em] text-lateral-seccion uppercase">
              {seccion.titulo}
            </p>
          )}
          <ul className="flex flex-col gap-1">
            {seccion.entradas
              .filter((entrada) => !(sinInicio && entrada.inicio))
              .map((entrada) => (
                <li key={entrada.ruta}>
                  <EnlaceMenu entrada={entrada} onNavegar={onNavegar} />
                </li>
              ))}
          </ul>
        </div>
      ))}
    </>
  );
}

/** Menú lateral fijo de 248 px (marco/marco-*.png), sólo desde `lg`. */
export function MenuLateral({ rol }: { rol: RolUsuario }) {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] flex-col bg-lateral px-3.5 pt-5 pb-4 lg:flex">
      <NavLink to={INICIO_POR_ROL[rol]} aria-label="Ir al inicio" className="rounded-control px-2">
        <Logo />
      </NavLink>
      <nav aria-label="Menú principal" className="mt-6 flex-1 overflow-y-auto">
        <SeccionesMenu rol={rol} />
      </nav>
      <div className="mt-4 border-t border-lateral-borde pt-4">
        <TarjetaUsuario rol={rol} />
      </div>
    </aside>
  );
}
