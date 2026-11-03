import type { RolUsuario } from '@taller/shared';
import { Navigate, type RouteObject } from 'react-router';
import { PaginaAgenda } from '@/features/agenda/pages/PaginaAgenda';
import { PaginaConfigAgenda } from '@/features/agenda/pages/PaginaConfigAgenda';
import { PaginaAsistente } from '@/features/asistente/pages/PaginaAsistente';
import { PaginaIngreso } from '@/features/auth/pages/PaginaIngreso';
import { PaginaMiCuenta } from '@/features/auth/pages/PaginaMiCuenta';
import { PaginaRegistro } from '@/features/auth/pages/PaginaRegistro';
import { PaginaIntervalos } from '@/features/catalogo/pages/PaginaIntervalos';
import { PaginaClientes } from '@/features/clientes/pages/PaginaClientes';
import {
  PaginaHistorialCliente,
  PaginaHistorialTaller,
  PaginaHistorialVehiculo,
} from '@/features/historial/pages/PaginaHistorial';
import { PaginaAvisos } from '@/features/notificaciones/pages/PaginaAvisos';
import { PaginaMisOrdenes } from '@/features/ordenes/pages/PaginaMisOrdenes';
import { PaginaOrdenes } from '@/features/ordenes/pages/PaginaOrdenes';
import { PaginaPresupuesto } from '@/features/presupuestos/pages/PaginaPresupuesto';
import { PaginaPresupuestoCliente } from '@/features/presupuestos/pages/PaginaPresupuestoCliente';
import { PaginaMisTurnos } from '@/features/turnos/pages/PaginaMisTurnos';
import { PaginaPedirTurno } from '@/features/turnos/pages/PaginaPedirTurno';
import { PaginaUsuarios } from '@/features/usuarios/pages/PaginaUsuarios';
import { PaginaFichaVehiculo } from '@/features/vehiculos/pages/PaginaFichaVehiculo';
import { PaginaMisVehiculos } from '@/features/vehiculos/pages/PaginaMisVehiculos';
import { RedirigirAlInicio, RequiereSesion, SoloAnonimo } from './guardias';
import { MarcoApp } from './layouts/MarcoApp';
import type { HandleRuta } from './layouts/titulo-de-ruta';
import { InicioCliente } from './rutas/InicioCliente';
import { PaginaEnConstruccion, PanelTaller } from './rutas/PaginaEnConstruccion';
import { PaginaNoEncontrada } from './rutas/PaginaNoEncontrada';

// Mapa de rutas por rol de docs/02 §12.1. Cada sección es un placeholder hasta el hito que la implementa.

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

/** Rutas de un rol: el guard de sesión y rol envuelve al marco. */
const areaDe = (path: string, roles: readonly RolUsuario[], hijos: RouteObject[]): RouteObject => ({
  path,
  element: <RequiereSesion roles={roles} />,
  children: [{ element: <MarcoApp />, children: hijos }],
});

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
  { path: '/', element: <RedirigirAlInicio /> },
  {
    element: <SoloAnonimo />,
    children: [
      { path: '/login', element: <PaginaIngreso /> },
      { path: '/registro', element: <PaginaRegistro /> },
    ],
  },
  areaDe(
    '/admin',
    ['ADMIN'],
    [
      panelTaller,
      { path: 'usuarios', element: <PaginaUsuarios />, handle: { titulo: 'Usuarios' } satisfies HandleRuta },
      {
        path: 'agenda',
        element: <PaginaConfigAgenda />,
        handle: { titulo: 'Agenda y horarios' } satisfies HandleRuta,
      },
      {
        path: 'catalogo/intervalos',
        element: <PaginaIntervalos />,
        handle: { titulo: 'Intervalos de servicio' } satisfies HandleRuta,
      },
    ],
  ),
  areaDe(
    '/taller',
    ['MECANICO', 'ADMIN'],
    [
      panelTaller,
      {
        path: 'clientes',
        element: <PaginaClientes />,
        handle: { titulo: 'Clientes y vehículos' } satisfies HandleRuta,
      },
      {
        path: 'clientes/:id',
        element: <PaginaClientes />,
        handle: { titulo: 'Clientes y vehículos', volver: '/taller/clientes' } satisfies HandleRuta,
      },
      {
        path: 'vehiculos/:id',
        element: <PaginaFichaVehiculo />,
        handle: { titulo: 'Ficha del vehículo' } satisfies HandleRuta,
      },
      {
        path: 'vehiculos/:id/historial',
        element: <PaginaHistorialVehiculo />,
        handle: { titulo: 'Historial clínico', volver: '/taller/historial' } satisfies HandleRuta,
      },
      {
        path: 'historial',
        element: <PaginaHistorialTaller />,
        handle: { titulo: 'Historial clínico' } satisfies HandleRuta,
      },
      {
        path: 'agenda',
        element: <PaginaAgenda />,
        handle: { titulo: 'Agenda y puestos' } satisfies HandleRuta,
      },
      {
        path: 'ordenes',
        element: <PaginaOrdenes />,
        handle: { titulo: 'Órdenes de trabajo' } satisfies HandleRuta,
      },
      {
        path: 'presupuestos/:id',
        element: <PaginaPresupuesto />,
        handle: { titulo: 'Presupuesto', volver: '/taller/ordenes' } satisfies HandleRuta,
      },
      {
        // El menú trae "Presupuestos" suelto (design-tokens.md §6), pero nunca hubo una lista propia
        // planeada (docs/plan/M5-ordenes-presupuestos.md): se entra siempre desde la orden de trabajo.
        path: 'presupuestos',
        element: <Navigate to="/taller/ordenes" replace />,
      },
      ...secciones([{ path: 'asistente', titulo: 'Asistente IA', hito: null }]),
    ],
  ),
  areaDe(
    '/cliente',
    ['CLIENTE'],
    [
      { index: true, element: <InicioCliente />, handle: { titulo: 'Mi panel' } satisfies HandleRuta },
      {
        path: 'vehiculos',
        element: <PaginaMisVehiculos />,
        handle: { titulo: 'Mis vehículos' } satisfies HandleRuta,
      },
      {
        path: 'vehiculos/:id',
        element: <PaginaFichaVehiculo />,
        handle: { titulo: 'Mi vehículo', volver: '/cliente/vehiculos' } satisfies HandleRuta,
      },
      {
        path: 'vehiculos/:id/historial',
        element: <PaginaHistorialVehiculo />,
        handle: { titulo: 'Historial clínico', volver: '/cliente/vehiculos' } satisfies HandleRuta,
      },
      {
        path: 'historial',
        element: <PaginaHistorialCliente />,
        handle: { titulo: 'Mi historial clínico' } satisfies HandleRuta,
      },
      {
        path: 'cuenta',
        element: <PaginaMiCuenta />,
        handle: { titulo: 'Mi cuenta', volver: '/cliente/vehiculos' } satisfies HandleRuta,
      },
      {
        path: 'turnos',
        element: <PaginaMisTurnos />,
        handle: { titulo: 'Turnos' } satisfies HandleRuta,
      },
      {
        path: 'turnos/nuevo',
        element: <PaginaPedirTurno />,
        handle: { titulo: 'Pedir turno', volver: '/cliente/turnos' } satisfies HandleRuta,
      },
      {
        path: 'presupuestos/:id',
        element: <PaginaPresupuestoCliente />,
        handle: { titulo: 'Presupuesto', volver: '/cliente/vehiculos' } satisfies HandleRuta,
      },
      {
        path: 'ordenes',
        element: <PaginaMisOrdenes />,
        handle: { titulo: 'Mis órdenes' } satisfies HandleRuta,
      },
      {
        // El menú trae "Mis presupuestos" suelto a /cliente/presupuestos (design-tokens.md §6), pero nunca hubo
        // una lista propia ahí: movil/m-ordenes.png muestra que ese destino es justamente "Mis órdenes" (M5-P8).
        path: 'presupuestos',
        element: <Navigate to="/cliente/ordenes" replace />,
      },
      {
        path: 'asistente',
        element: <PaginaAsistente />,
        handle: { titulo: 'Asistente IA' } satisfies HandleRuta,
      },
    ],
  ),
  // Las notificaciones son de cualquier rol: en el celular la campana lleva acá; en escritorio abre un panel.
  areaDe(
    '/avisos',
    ['ADMIN', 'MECANICO', 'CLIENTE'],
    [
      {
        index: true,
        element: <PaginaAvisos />,
        handle: { titulo: 'Avisos', volver: '/' } satisfies HandleRuta,
      },
    ],
  ),
  ...rutasDeDesarrollo,
  { path: '*', element: <PaginaNoEncontrada /> },
];
