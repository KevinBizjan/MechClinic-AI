import type { FixturePerf } from '../../src/db/seeds/volumen';

export type Rol = 'admin' | 'mecanico' | 'cliente';

export interface RutaPerf {
  nombre: string;
  rol: Rol;
  ruta: (fixture: FixturePerf) => string;
}

// Las 15 rutas más usadas (M9-P2, docs/plan/M9-release.md): tablero, disponibilidad, historial, presupuesto y
// búsquedas, cada una con el rol que de verdad la consulta. `vehiculos?patente=` y `subsistemas` son control:
// ya estaban bien indexadas antes de este hito, sirven de referencia de cuánto tarda una ruta "sana".
export const RUTAS: RutaPerf[] = [
  { nombre: 'Tablero de OTs', rol: 'admin', ruta: () => '/ordenes-trabajo?page=1&pageSize=20' },
  { nombre: 'Detalle de OT', rol: 'admin', ruta: (f) => `/ordenes-trabajo/${f.ids.otConItems}` },
  { nombre: 'Ítems de la OT', rol: 'mecanico', ruta: (f) => `/ordenes-trabajo/${f.ids.otConItems}/items` },
  {
    nombre: 'Disponibilidad',
    rol: 'cliente',
    ruta: () => `/disponibilidad?desde=${new Date().toISOString().slice(0, 10)}&subsistemaId=1`,
  },
  { nombre: 'Listado de turnos', rol: 'admin', ruta: () => '/turnos?page=1&pageSize=20' },
  { nombre: 'Detalle de turno', rol: 'admin', ruta: (f) => `/turnos/${f.ids.turnoFuturo}` },
  {
    nombre: 'Historial clínico',
    rol: 'cliente',
    ruta: (f) => `/vehiculos/${f.clienteAncla.vehiculoId}/historial`,
  },
  {
    nombre: 'Próximos servicios',
    rol: 'cliente',
    ruta: (f) => `/vehiculos/${f.clienteAncla.vehiculoId}/proximos-servicios`,
  },
  { nombre: 'Detalle de presupuesto', rol: 'mecanico', ruta: (f) => `/presupuestos/${f.ids.presupuesto}` },
  { nombre: 'Buscar vehículo por patente (control)', rol: 'admin', ruta: () => '/vehiculos?patente=HJK482' },
  { nombre: 'Buscar clientes', rol: 'admin', ruta: () => '/clientes?q=Gonz&page=1&pageSize=20' },
  { nombre: 'Buscar repuestos', rol: 'admin', ruta: () => '/repuestos?q=freno' },
  { nombre: 'Subsistemas (control)', rol: 'mecanico', ruta: () => '/subsistemas' },
  {
    nombre: 'Vehículos del cliente',
    rol: 'admin',
    ruta: (f) => `/clientes/${f.clienteAncla.clienteId}/vehiculos`,
  },
  { nombre: 'Notificaciones', rol: 'mecanico', ruta: () => '/notificaciones' },
];
