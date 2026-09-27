import type { RolUsuario, UsuarioSesionDTO } from '@taller/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { rutas } from '@/app/router';
import { Toaster } from '@/components/ui/sonner';
import { guardarSesion, limpiarSesion } from '@/lib/sesion';

export const USUARIOS: Record<RolUsuario, UsuarioSesionDTO> = {
  ADMIN: {
    id: 1,
    email: 'laura@taller.test',
    rol: 'ADMIN',
    nombre: 'Laura',
    apellido: 'Rossi',
    clienteId: null,
    empleadoId: 1,
  },
  MECANICO: {
    id: 2,
    email: 'diego@taller.test',
    rol: 'MECANICO',
    nombre: 'Diego',
    apellido: 'Paz',
    clienteId: null,
    empleadoId: 2,
  },
  CLIENTE: {
    id: 3,
    email: 'marcos@correo.ar',
    rol: 'CLIENTE',
    nombre: 'Marcos',
    apellido: 'Ledesma',
    clienteId: 7,
    empleadoId: null,
  },
};

export const sesionDe = (rol: RolUsuario) => ({ accessToken: `token-${rol}`, usuario: USUARIOS[rol] });

interface OpcionesRender {
  /** Sesión inicial. Sin indicarla, queda "cargando", como antes del refresh silencioso. */
  sesion?: RolUsuario | 'anonima';
}

/** Renderiza la app en `ruta` con el router real, en memoria. */
export function renderizarEn(ruta: string, { sesion }: OpcionesRender = {}) {
  if (sesion === 'anonima') limpiarSesion();
  else if (sesion) guardarSesion(sesionDe(sesion));
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return {
    router,
    ...render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>,
    ),
  };
}
