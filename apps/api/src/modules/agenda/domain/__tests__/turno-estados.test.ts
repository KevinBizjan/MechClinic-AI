import { ESTADOS_TURNO, type EstadoTurno } from '@taller/shared';
import { describe, expect, it } from 'vitest';
import {
  type AccionTurno,
  ESTADOS_QUE_OCUPAN_PUESTO,
  puedeReprogramarse,
  siguienteEstado,
} from '../turno-estados';

// La tabla completa de docs/03 §7.1: cada acción, desde qué estados y a cuál lleva.
const PERMITIDAS: Record<AccionTurno, Partial<Record<EstadoTurno, EstadoTurno>>> = {
  CONFIRMAR: { PRE_RESERVADO: 'CONFIRMADO' },
  CANCELAR: { PRE_RESERVADO: 'CANCELADO', CONFIRMADO: 'CANCELADO' },
  MARCAR_AUSENTE: { CONFIRMADO: 'AUSENTE' },
  EXPIRAR: { PRE_RESERVADO: 'EXPIRADO' },
  INGRESAR: { CONFIRMADO: 'INGRESADO' },
  COMPLETAR: { INGRESADO: 'COMPLETADO' },
  CANCELAR_INGRESO: { INGRESADO: 'CANCELADO' },
};

describe('siguienteEstado', () => {
  const casos = (Object.keys(PERMITIDAS) as AccionTurno[]).flatMap((accion) =>
    ESTADOS_TURNO.map((estado) => [accion, estado, PERMITIDAS[accion][estado] ?? null] as const),
  );

  it.each(casos)('%s desde %s → %s', (accion, estado, esperado) => {
    expect(siguienteEstado(estado, accion)).toBe(esperado);
  });

  it('desde un estado terminal ninguna acción es posible', () => {
    for (const estado of ['COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO'] as const) {
      for (const accion of Object.keys(PERMITIDAS) as AccionTurno[]) {
        expect(siguienteEstado(estado, accion)).toBeNull();
      }
    }
  });
});

describe('puedeReprogramarse', () => {
  it.each(ESTADOS_TURNO)('%s', (estado) => {
    expect(puedeReprogramarse(estado)).toBe(estado === 'PRE_RESERVADO' || estado === 'CONFIRMADO');
  });
});

describe('ESTADOS_QUE_OCUPAN_PUESTO', () => {
  it('son los tres estados no terminales que cubre el EXCLUDE', () => {
    expect([...ESTADOS_QUE_OCUPAN_PUESTO]).toEqual(['PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO']);
  });
});
