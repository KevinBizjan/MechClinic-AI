import { describe, expect, it } from 'vitest';
import { estadoVisibleOT } from '../estado-visible';

// Un test por fila de la tabla de docs/requisitos/02 §2.
describe('estadoVisibleOT', () => {
  it('PENDIENTE sin presupuesto → Borrador', () => {
    expect(estadoVisibleOT({ estado: 'PENDIENTE' }, null)).toBe('BORRADOR');
  });

  it('PENDIENTE con un presupuesto BORRADOR → Borrador', () => {
    expect(estadoVisibleOT({ estado: 'PENDIENTE' }, { estado: 'BORRADOR' })).toBe('BORRADOR');
  });

  it('PENDIENTE con un presupuesto EMITIDO → Presupuestado', () => {
    expect(estadoVisibleOT({ estado: 'PENDIENTE' }, { estado: 'EMITIDO' })).toBe('PRESUPUESTADO');
  });

  it('EN_REPARACION → En Reparación, sin importar el presupuesto', () => {
    expect(estadoVisibleOT({ estado: 'EN_REPARACION' }, null)).toBe('EN_REPARACION');
    expect(estadoVisibleOT({ estado: 'EN_REPARACION' }, { estado: 'APROBADO' })).toBe('EN_REPARACION');
  });

  it('ESPERA_REPUESTOS → Espera de Repuestos', () => {
    expect(estadoVisibleOT({ estado: 'ESPERA_REPUESTOS' }, null)).toBe('ESPERA_REPUESTOS');
  });

  it('FINALIZADO → Finalizado', () => {
    expect(estadoVisibleOT({ estado: 'FINALIZADO' }, null)).toBe('FINALIZADO');
  });

  it('ENTREGADO → Entregado', () => {
    expect(estadoVisibleOT({ estado: 'ENTREGADO' }, null)).toBe('ENTREGADO');
  });

  it('CANCELADA con el presupuesto que la originó en RECHAZADO → Rechazado', () => {
    expect(estadoVisibleOT({ estado: 'CANCELADA' }, { estado: 'RECHAZADO' })).toBe('RECHAZADO');
  });

  it('CANCELADA por desistimiento, sin un presupuesto rechazado → Cancelada', () => {
    expect(estadoVisibleOT({ estado: 'CANCELADA' }, null)).toBe('CANCELADA');
    expect(estadoVisibleOT({ estado: 'CANCELADA' }, { estado: 'ANULADO' })).toBe('CANCELADA');
  });

  it('PENDIENTE con un presupuesto ya aprobado (transitorio) → Borrador', () => {
    expect(estadoVisibleOT({ estado: 'PENDIENTE' }, { estado: 'APROBADO' })).toBe('BORRADOR');
  });
});
