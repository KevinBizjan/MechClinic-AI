import { ESTADOS_OT, type EstadoOT } from '@taller/shared';
import { describe, expect, it } from 'vitest';
import { type AccionOT, siguienteEstadoOT } from '../ot-estados';

// La tabla completa de docs/03 §7.2: cada acción, desde qué estado y a cuál lleva.
const PERMITIDAS: Record<AccionOT, Partial<Record<EstadoOT, EstadoOT>>> = {
  APROBAR_PRESUPUESTO: { PENDIENTE: 'EN_REPARACION' },
  CANCELAR: { PENDIENTE: 'CANCELADA' },
  PAUSAR_ESPERA_REPUESTOS: { EN_REPARACION: 'ESPERA_REPUESTOS' },
  REANUDAR: { ESPERA_REPUESTOS: 'EN_REPARACION' },
  FINALIZAR: { EN_REPARACION: 'FINALIZADO' },
  ENTREGAR: { FINALIZADO: 'ENTREGADO' },
};

describe('siguienteEstadoOT', () => {
  const casos = (Object.keys(PERMITIDAS) as AccionOT[]).flatMap((accion) =>
    ESTADOS_OT.map((estado) => [accion, estado, PERMITIDAS[accion][estado] ?? null] as const),
  );

  it.each(casos)('%s desde %s → %s', (accion, estado, esperado) => {
    expect(siguienteEstadoOT(estado, accion)).toBe(esperado);
  });

  // ADR-016: ESPERA_REPUESTOS es una sub-fase de EN_REPARACION, nunca un atajo a FINALIZADO.
  it('no permite FINALIZAR directo desde ESPERA_REPUESTOS', () => {
    expect(siguienteEstadoOT('ESPERA_REPUESTOS', 'FINALIZAR')).toBeNull();
  });

  it('sólo se entra a ESPERA_REPUESTOS desde EN_REPARACION y sólo se sale hacia EN_REPARACION', () => {
    for (const estado of ESTADOS_OT) {
      expect(siguienteEstadoOT(estado, 'PAUSAR_ESPERA_REPUESTOS') === 'ESPERA_REPUESTOS').toBe(
        estado === 'EN_REPARACION',
      );
    }
    expect(siguienteEstadoOT('ESPERA_REPUESTOS', 'REANUDAR')).toBe('EN_REPARACION');
  });

  it('CANCELAR sólo es posible desde PENDIENTE (OT-1)', () => {
    for (const estado of ESTADOS_OT) {
      expect(siguienteEstadoOT(estado, 'CANCELAR') === 'CANCELADA').toBe(estado === 'PENDIENTE');
    }
  });

  it('desde un estado terminal ninguna acción es posible', () => {
    for (const estado of ['ENTREGADO', 'CANCELADA'] as const) {
      for (const accion of Object.keys(PERMITIDAS) as AccionOT[]) {
        expect(siguienteEstadoOT(estado, accion)).toBeNull();
      }
    }
  });
});
