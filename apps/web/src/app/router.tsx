import { Navigate, type RouteObject } from 'react-router';
import { MarcoApp } from './layouts/MarcoApp';
import type { HandleRuta } from './layouts/titulo-de-ruta';
import { IngresoPendiente } from './rutas/IngresoPendiente';
import { InicioCliente } from './rutas/InicioCliente';
import { PaginaEnConstruccion, PanelTaller } from './rutas/PaginaEnConstruccion';
import { PaginaNoEncontrada } from './rutas/PaginaNoEncontrada';

// Mapa de rutas por rol de docs/02 §12. Cada sección es un placeholder hasta el hito que la implementa.

interface Seccion {
  path: string;
  titulo: string;
  hito: string | null;
}

const secciones = (lista: Seccion[]): RouteObject[] =>
  lista.map(({ path, titulo, hito }) => ({
    path,
    element: <PaginaEnConstruccion hito={hito} />,
    handle: { titulo } satisfies HandleRuta,
  }));

const panelTaller: RouteObject = {
  index: true,
  element: <PanelTaller />,
  handle: { titulo: 'Panel del taller' } satisfies HandleRuta,
};

// Sólo en desarrollo: Vite reemplaza import.meta.env.DEV por false en el build y descarta esta ruta.
const rutasDeDesarrollo: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '/dev/estados',
        lazy: async () => ({ Component: (await import('../dev/EstadosDemo')).EstadosDemo }),
      },
    ]
  : [];

export const rutas: RouteObject[] = [
  { path: '/', element: <Navigate to="/login" replace /> },
  { path: '/login', element: <IngresoPendiente /> },
  {
    path: '/admin',
    element: <MarcoApp />,
    children: [
      panelTaller,
      ...secciones([
        { path: 'agenda', titulo: 'Agenda y horarios', hito: 'M4-P6' },
        { path: 'usuarios', titulo: 'Usuarios', hito: 'M2-P7' },
        { path: 'catalogo/intervalos', titulo: 'Intervalos de servicio', hito: 'M6-P7' },
      ]),
    ],
  },
  {
    path: '/taller',
    element: <MarcoApp />,
    children: [
      panelTaller,
      ...secciones([
        { path: 'agenda', titulo: 'Agenda y puestos', hito: 'M4-P7' },
        { path: 'ordenes', titulo: 'Órdenes de trabajo', hito: 'M5-P6' },
        { path: 'presupuestos', titulo: 'Presupuestos', hito: 'M5-P7' },
        { path: 'clientes', titulo: 'Clientes y vehículos', hito: 'M3-P4' },
        { path: 'historial', titulo: 'Historial clínico', hito: 'M6-P6' },
        { path: 'asistente', titulo: 'Asistente IA', hito: null },
      ]),
    ],
  },
  {
    path: '/cliente',
    element: <MarcoApp />,
    children: [
      { index: true, element: <InicioCliente />, handle: { titulo: 'Mi panel' } satisfies HandleRuta },
      ...secciones([
        { path: 'vehiculos', titulo: 'Mis vehículos', hito: 'M3-P6' },
        { path: 'turnos', titulo: 'Mis turnos', hito: 'M4-P8' },
        { path: 'presupuestos', titulo: 'Mis presupuestos', hito: 'M5-P8' },
        { path: 'historial', titulo: 'Mi historial clínico', hito: 'M6-P6' },
        { path: 'asistente', titulo: 'Asistente IA', hito: 'M7-P7' },
        { path: 'cuenta', titulo: 'Mi cuenta', hito: 'M3-P6' },
      ]),
    ],
  },
  ...rutasDeDesarrollo,
  { path: '*', element: <PaginaNoEncontrada /> },
];
