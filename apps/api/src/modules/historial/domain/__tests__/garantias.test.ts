import { describe, expect, it } from 'vitest';
import { evaluarGarantia } from '../garantias';

const base = { entregadoEl: '2023-09-20', kmIngreso: 61_500, kmActual: 70_000, hoy: '2024-06-01' };

describe('evaluarGarantia', () => {
  it('sin meses ni km no hay garantía', () => {
    expect(evaluarGarantia({ ...base, garantiaMeses: null, garantiaKm: null })).toBeNull();
  });

  it('vigente mientras no pasó ni la fecha ni el km', () => {
    expect(evaluarGarantia({ ...base, garantiaMeses: 12, garantiaKm: 20_000 })).toEqual({
      meses: 12,
      km: 20_000,
      venceEl: '2024-09-20',
      venceKm: 81_500,
      estado: 'VIGENTE',
    });
  });

  it('el día del vencimiento todavía está vigente', () => {
    const garantia = evaluarGarantia({ ...base, garantiaMeses: 12, garantiaKm: null, hoy: '2024-09-20' });
    expect(garantia?.estado).toBe('VIGENTE');
  });

  it('vencida por fecha', () => {
    const garantia = evaluarGarantia({ ...base, garantiaMeses: 12, garantiaKm: 20_000, hoy: '2024-09-21' });
    expect(garantia?.estado).toBe('VENCIDA');
  });

  it('vencida por km aunque la fecha siga vigente', () => {
    const garantia = evaluarGarantia({ ...base, garantiaMeses: 12, garantiaKm: 20_000, kmActual: 81_501 });
    expect(garantia?.estado).toBe('VENCIDA');
  });

  it('una garantía sólo por km no mira la fecha', () => {
    const garantia = evaluarGarantia({
      ...base,
      garantiaMeses: null,
      garantiaKm: 20_000,
      hoy: '2035-01-01',
    });
    expect(garantia).toMatchObject({ venceEl: null, venceKm: 81_500, estado: 'VIGENTE' });
  });
});
