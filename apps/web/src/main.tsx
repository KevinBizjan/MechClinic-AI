import './styles/globals.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { Proveedores } from './app/Proveedores';
import { rutas } from './app/router';

const raiz = document.getElementById('root');
if (!raiz) throw new Error('Falta el elemento #root en index.html.');

createRoot(raiz).render(
  <StrictMode>
    <Proveedores>
      <RouterProvider router={createBrowserRouter(rutas)} />
    </Proveedores>
  </StrictMode>,
);
