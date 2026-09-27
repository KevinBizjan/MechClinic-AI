import type { RolUsuario } from '@taller/shared';
import {
  Calendar,
  Car,
  ClipboardList,
  FileText,
  History,
  LayoutDashboard,
  type LucideIcon,
  SlidersHorizontal,
  Sparkles,
  Timer,
  User,
  Users,
} from 'lucide-react';

// Menú por rol de docs/wireframes/design-tokens.md §6; las rutas están en docs/02 §12.

export interface EntradaMenu {
  etiqueta: string;
  ruta: string;
  icono: LucideIcon;
  /** Lleva el chip "IA": todo lo del asistente se distingue (CLAUDE.md §7). */
  ia?: boolean;
  /** Es la página de inicio del rol: el menú móvil no la lista porque el logo ya lleva ahí. */
  inicio?: boolean;
}

export interface SeccionMenu {
  titulo: string;
  entradas: EntradaMenu[];
}

const agenda: EntradaMenu = { etiqueta: 'Agenda y puestos', ruta: '/taller/agenda', icono: Calendar };
const ordenes: EntradaMenu = {
  etiqueta: 'Órdenes de trabajo',
  ruta: '/taller/ordenes',
  icono: ClipboardList,
};
const presupuestos: EntradaMenu = { etiqueta: 'Presupuestos', ruta: '/taller/presupuestos', icono: FileText };
const historial: EntradaMenu = { etiqueta: 'Historial clínico', ruta: '/taller/historial', icono: History };
const asistente: EntradaMenu = {
  etiqueta: 'Asistente IA',
  ruta: '/taller/asistente',
  icono: Sparkles,
  ia: true,
};

export const INICIO_POR_ROL: Record<RolUsuario, string> = {
  ADMIN: '/admin',
  MECANICO: '/taller',
  CLIENTE: '/cliente',
};

export const DESCRIPCION_ROL: Record<RolUsuario, string> = {
  ADMIN: 'Administración',
  MECANICO: 'Mecánico',
  CLIENTE: 'Cliente',
};

export const MENU_POR_ROL: Record<RolUsuario, SeccionMenu[]> = {
  ADMIN: [
    {
      titulo: 'Recepción',
      entradas: [
        { etiqueta: 'Panel', ruta: '/admin', icono: LayoutDashboard, inicio: true },
        agenda,
        ordenes,
        presupuestos,
        { etiqueta: 'Clientes y vehículos', ruta: '/taller/clientes', icono: Users },
        historial,
        asistente,
      ],
    },
    {
      titulo: 'Administración',
      entradas: [
        { etiqueta: 'Agenda y horarios', ruta: '/admin/agenda', icono: SlidersHorizontal },
        { etiqueta: 'Usuarios', ruta: '/admin/usuarios', icono: User },
        { etiqueta: 'Intervalos de servicio', ruta: '/admin/catalogo/intervalos', icono: Timer },
      ],
    },
  ],
  MECANICO: [
    {
      titulo: 'Taller',
      entradas: [
        { etiqueta: 'Panel', ruta: '/taller', icono: LayoutDashboard, inicio: true },
        agenda,
        ordenes,
        presupuestos,
        historial,
        asistente,
      ],
    },
  ],
  CLIENTE: [
    {
      titulo: 'Mi cuenta',
      entradas: [
        { etiqueta: 'Mi panel', ruta: '/cliente', icono: LayoutDashboard, inicio: true },
        { etiqueta: 'Mis turnos', ruta: '/cliente/turnos', icono: Calendar },
        { etiqueta: 'Mis presupuestos', ruta: '/cliente/presupuestos', icono: FileText },
        { etiqueta: 'Mi historial clínico', ruta: '/cliente/historial', icono: History },
        { etiqueta: 'Asistente IA', ruta: '/cliente/asistente', icono: Sparkles, ia: true },
      ],
    },
  ],
};

/** Barra inferior del cliente en móvil (design-tokens §8). "Vehículos" es su inicio en el celular. */
export const BARRA_INFERIOR_CLIENTE: EntradaMenu[] = [
  { etiqueta: 'Vehículos', ruta: '/cliente/vehiculos', icono: Car },
  { etiqueta: 'Asistente', ruta: '/cliente/asistente', icono: Sparkles, ia: true },
  { etiqueta: 'Turnos', ruta: '/cliente/turnos', icono: Calendar },
  { etiqueta: 'Presupuestos', ruta: '/cliente/presupuestos', icono: FileText },
  { etiqueta: 'Historial', ruta: '/cliente/historial', icono: History },
];
