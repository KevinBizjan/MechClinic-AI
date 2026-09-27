import { describe, expect, it } from 'vitest';
import { BARRA_INFERIOR_CLIENTE, MENU_POR_ROL } from '../navegacion';

const etiquetas = (rol: keyof typeof MENU_POR_ROL) =>
  MENU_POR_ROL[rol].map((seccion) => [seccion.titulo, seccion.entradas.map((entrada) => entrada.etiqueta)]);

// Entradas de docs/wireframes/design-tokens.md §6.
describe('menú por rol', () => {
  it('admin: recepción y administración', () => {
    expect(etiquetas('ADMIN')).toEqual([
      [
        'Recepción',
        [
          'Panel',
          'Agenda y puestos',
          'Órdenes de trabajo',
          'Presupuestos',
          'Clientes y vehículos',
          'Historial clínico',
          'Asistente IA',
        ],
      ],
      ['Administración', ['Agenda y horarios', 'Usuarios', 'Intervalos de servicio']],
    ]);
  });

  it('mecánico: sin clientes ni administración', () => {
    expect(etiquetas('MECANICO')).toEqual([
      [
        'Taller',
        [
          'Panel',
          'Agenda y puestos',
          'Órdenes de trabajo',
          'Presupuestos',
          'Historial clínico',
          'Asistente IA',
        ],
      ],
    ]);
  });

  it('cliente: su panel, turnos, presupuestos, historial y asistente', () => {
    expect(etiquetas('CLIENTE')).toEqual([
      ['Mi cuenta', ['Mi panel', 'Mis turnos', 'Mis presupuestos', 'Mi historial clínico', 'Asistente IA']],
    ]);
    expect(BARRA_INFERIOR_CLIENTE.map((entrada) => entrada.etiqueta)).toEqual([
      'Vehículos',
      'Asistente',
      'Turnos',
      'Presupuestos',
      'Historial',
    ]);
  });

  it('sólo el asistente lleva el chip IA', () => {
    const conIa = Object.values(MENU_POR_ROL)
      .flatMap((secciones) => secciones.flatMap((seccion) => seccion.entradas))
      .filter((entrada) => entrada.ia)
      .map((entrada) => entrada.etiqueta);
    expect(new Set(conIa)).toEqual(new Set(['Asistente IA']));
  });
});
