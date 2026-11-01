import { describe, expect, it } from 'vitest';
import { aplicarReglasSeguridad } from '../reglas-seguridad';

const base = { severidadPrevia: null, severidadNueva: 'BAJA' as const };

describe('aplicarReglasSeguridad', () => {
  it('"el pedal se va al fondo" sube a CRITICA aunque el LLM haya devuelto BAJA', () => {
    const resultado = aplicarReglasSeguridad({
      ...base,
      textoCliente: 'El pedal se va al fondo cuando freno fuerte',
    });
    expect(resultado.severidad).toBe('CRITICA');
    expect(resultado.activada).toBe(true);
  });

  it('no activa la red si no hay patrón crítico y la severidad es baja', () => {
    const resultado = aplicarReglasSeguridad({
      ...base,
      textoCliente: 'Hace un ruidito al arrancar en frío',
    });
    expect(resultado.severidad).toBe('BAJA');
    expect(resultado.activada).toBe(false);
  });

  it('si el LLM ya clasificó CRITICA, activa la red aunque no matchee ningún patrón', () => {
    const resultado = aplicarReglasSeguridad({
      ...base,
      textoCliente: 'algo raro pasa con el auto',
      severidadNueva: 'CRITICA',
    });
    expect(resultado.severidad).toBe('CRITICA');
    expect(resultado.activada).toBe(true);
  });

  it('nunca baja la severidad: si la ficha ya era CRITICA, sigue CRITICA aunque este turno sea BAJA', () => {
    const resultado = aplicarReglasSeguridad({
      ...base,
      textoCliente: 'ya se solucionó solo',
      severidadPrevia: 'CRITICA',
      severidadNueva: 'BAJA',
    });
    expect(resultado.severidad).toBe('CRITICA');
    expect(resultado.activada).toBe(true);
  });

  it('toma el mayor entre la severidad previa y la nueva cuando ninguna es CRITICA', () => {
    const resultado = aplicarReglasSeguridad({
      ...base,
      textoCliente: 'sigue el mismo ruido',
      severidadPrevia: 'ALTA',
      severidadNueva: 'MEDIA',
    });
    expect(resultado.severidad).toBe('ALTA');
    expect(resultado.activada).toBe(false);
  });

  it('detecta variantes: "no frena", "humo", "olor a nafta"', () => {
    for (const texto of ['el auto no frena bien', 'sale humo del motor', 'siento olor a nafta fuerte']) {
      expect(aplicarReglasSeguridad({ ...base, textoCliente: texto }).severidad).toBe('CRITICA');
    }
  });
});
