import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { rutas } from '@/app/router';

/** Renderiza la app en `ruta` con el router real, en memoria. */
export function renderizarEn(ruta: string) {
  const router = createMemoryRouter(rutas, { initialEntries: [ruta] });
  return { router, ...render(<RouterProvider router={router} />) };
}
