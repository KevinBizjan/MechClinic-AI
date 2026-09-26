import type { RolUsuario } from '@taller/shared';
import { Navigate, Outlet, useLocation } from 'react-router';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { Skeleton } from '@/components/ui/skeleton';
import { useSesion } from '@/lib/sesion';
import { INICIO_POR_ROL } from './navegacion';

interface EstadoNavegacion {
  desde?: string;
}

/** Mientras corre el refresh silencioso: la forma del marco, nunca una pantalla en blanco (CLAUDE.md §7). */
function CargandoSesion() {
  return (
    <EstadoCargando etiqueta="Cargando tu sesión">
      <div className="min-h-dvh bg-canvas lg:flex">
        <div className="hidden w-[248px] shrink-0 bg-lateral lg:block" />
        <div className="flex-1">
          <div className="h-14 border-b border-line bg-surface lg:h-16" />
          <div className="grid gap-4 px-4 py-4 lg:grid-cols-2 lg:px-7 lg:py-6">
            <Skeleton className="h-[140px]" />
            <Skeleton className="h-[140px]" />
          </div>
        </div>
      </div>
    </EstadoCargando>
  );
}

/**
 * Ruta protegida por rol (RF7). Sin sesión, al ingreso recordando la ruta pedida; con un rol no permitido, al
 * inicio de su rol (un CLIENTE que escribe /admin termina en /cliente).
 */
export function RequiereSesion({ roles }: { roles: readonly RolUsuario[] }) {
  const sesion = useSesion();
  const { pathname, search } = useLocation();
  if (sesion.estado === 'cargando') return <CargandoSesion />;
  if (sesion.estado === 'anonima') {
    const estado: EstadoNavegacion | null = sesion.porLogout ? null : { desde: `${pathname}${search}` };
    return <Navigate to="/login" replace state={estado} />;
  }
  if (!roles.includes(sesion.usuario.rol))
    return <Navigate to={INICIO_POR_ROL[sesion.usuario.rol]} replace />;
  return <Outlet />;
}

/**
 * Ingreso y registro: con la sesión iniciada llevan a la ruta que se había pedido o al inicio del rol. Así el
 * login no navega por su cuenta: al guardarse la sesión, este guard hace la redirección.
 */
export function SoloAnonimo() {
  const sesion = useSesion();
  const estado = useLocation().state as EstadoNavegacion | null;
  if (sesion.estado === 'cargando') return <CargandoSesion />;
  if (sesion.estado === 'autenticada') {
    return <Navigate to={estado?.desde ?? INICIO_POR_ROL[sesion.usuario.rol]} replace />;
  }
  return <Outlet />;
}

export function RedirigirAlInicio() {
  const sesion = useSesion();
  if (sesion.estado === 'cargando') return <CargandoSesion />;
  return (
    <Navigate to={sesion.estado === 'autenticada' ? INICIO_POR_ROL[sesion.usuario.rol] : '/login'} replace />
  );
}
