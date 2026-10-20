import { ESTADOS_PRESUPUESTO, type EstadoPresupuesto } from '@taller/shared';
import { describe, expect, it } from 'vitest';
import {
  type DecisionFinal,
  derivarEstadoRespuesta,
  puedeTransicionarPresupuesto,
} from '../presupuesto-estados';

// La tabla completa de docs/03 §7.3: desde qué estado se puede llegar a cuáles.
const PERMITIDOS: Record<EstadoPresupuesto, readonly EstadoPresupuesto[]> = {
  BORRADOR: ['EMITIDO', 'ANULADO'],
  EMITIDO: ['APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO', 'VENCIDO', 'ANULADO'],
  APROBADO: [],
  APROBADO_PARCIAL: [],
  RECHAZADO: [],
  VENCIDO: [],
  ANULADO: [],
};

describe('puedeTransicionarPresupuesto', () => {
  const casos = ESTADOS_PRESUPUESTO.flatMap((origen) =>
    ESTADOS_PRESUPUESTO.map((destino) => [origen, destino, PERMITIDOS[origen].includes(destino)] as const),
  );

  it.each(casos)('%s → %s: %s', (origen, destino, esperado) => {
    expect(puedeTransicionarPresupuesto(origen, destino)).toBe(esperado);
  });

  // PR-1: un presupuesto emitido es inmutable; las transiciones posteriores sólo se derivan de la
  // respuesta del cliente, el vencimiento o una anulación — nunca una edición directa.
  it('un presupuesto EMITIDO no puede volver a BORRADOR', () => {
    expect(puedeTransicionarPresupuesto('EMITIDO', 'BORRADOR')).toBe(false);
  });

  it('los estados resultantes de la respuesta del cliente son terminales', () => {
    for (const terminal of ['APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO', 'VENCIDO', 'ANULADO'] as const) {
      expect(PERMITIDOS[terminal]).toEqual([]);
      for (const destino of ESTADOS_PRESUPUESTO) {
        expect(puedeTransicionarPresupuesto(terminal, destino)).toBe(false);
      }
    }
  });
});

describe('derivarEstadoRespuesta', () => {
  it.each([
    [['APROBADO'], 'APROBADO'],
    [['APROBADO', 'APROBADO', 'APROBADO'], 'APROBADO'],
    [['RECHAZADO'], 'RECHAZADO'],
    [['RECHAZADO', 'RECHAZADO'], 'RECHAZADO'],
    [['APROBADO', 'RECHAZADO'], 'APROBADO_PARCIAL'],
    [['RECHAZADO', 'APROBADO', 'RECHAZADO'], 'APROBADO_PARCIAL'],
  ] satisfies [DecisionFinal[], EstadoPresupuesto][])('%j → %s', (decisiones, esperado) => {
    expect(derivarEstadoRespuesta(decisiones)).toBe(esperado);
  });

  it('una lista vacía no es una respuesta válida: es una precondición del dominio, no una regla de negocio', () => {
    expect(() => derivarEstadoRespuesta([])).toThrow();
  });
});
