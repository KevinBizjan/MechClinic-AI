import { describe, expect, it } from 'vitest';
import { conversacionAbierta, siguienteEstado } from '../conversacion-estados';

describe('siguienteEstado', () => {
  it('ACTIVA + COMPLETAR_TRIAJE → TRIAJE_COMPLETO', () => {
    expect(siguienteEstado('ACTIVA', 'COMPLETAR_TRIAJE')).toBe('TRIAJE_COMPLETO');
  });

  it('TRIAJE_COMPLETO + CORREGIR → ACTIVA (el cliente agrega o corrige síntomas)', () => {
    expect(siguienteEstado('TRIAJE_COMPLETO', 'CORREGIR')).toBe('ACTIVA');
  });

  it('TRIAJE_COMPLETO + RESERVAR → RESERVADA', () => {
    expect(siguienteEstado('TRIAJE_COMPLETO', 'RESERVAR')).toBe('RESERVADA');
  });

  it('DERIVAR vale desde ACTIVA y desde TRIAJE_COMPLETO', () => {
    expect(siguienteEstado('ACTIVA', 'DERIVAR')).toBe('DERIVADA');
    expect(siguienteEstado('TRIAJE_COMPLETO', 'DERIVAR')).toBe('DERIVADA');
  });

  it('ABANDONAR vale desde ACTIVA y desde TRIAJE_COMPLETO', () => {
    expect(siguienteEstado('ACTIVA', 'ABANDONAR')).toBe('ABANDONADA');
    expect(siguienteEstado('TRIAJE_COMPLETO', 'ABANDONAR')).toBe('ABANDONADA');
  });

  it('una conversación RESERVADA, DERIVADA o ABANDONADA es terminal: ninguna acción la mueve', () => {
    for (const estado of ['RESERVADA', 'DERIVADA', 'ABANDONADA'] as const) {
      for (const accion of ['COMPLETAR_TRIAJE', 'CORREGIR', 'RESERVAR', 'DERIVAR', 'ABANDONAR'] as const) {
        expect(siguienteEstado(estado, accion)).toBeNull();
      }
    }
  });

  it('no se puede reservar directo desde ACTIVA sin pasar por TRIAJE_COMPLETO', () => {
    expect(siguienteEstado('ACTIVA', 'RESERVAR')).toBeNull();
  });
});

describe('conversacionAbierta', () => {
  it('ACTIVA y TRIAJE_COMPLETO admiten más mensajes', () => {
    expect(conversacionAbierta('ACTIVA')).toBe(true);
    expect(conversacionAbierta('TRIAJE_COMPLETO')).toBe(true);
  });

  it('RESERVADA, DERIVADA y ABANDONADA no admiten más mensajes', () => {
    expect(conversacionAbierta('RESERVADA')).toBe(false);
    expect(conversacionAbierta('DERIVADA')).toBe(false);
    expect(conversacionAbierta('ABANDONADA')).toBe(false);
  });
});
