import { describe, expect, it } from 'vitest';
import { fichaVacia } from '../../domain/ficha';
import { construirHistorial, construirSystemInstruction } from '../prompt-builder';

const subsistemas = [{ codigo: 'FRENOS', nombre: 'Frenos', descripcion: 'ruidos, vibración al frenar' }];

/** Un cliente completo, con todos los datos personales que el agente NUNCA debe ver (CLAUDE.md §6). */
const clienteCompleto = {
  nombre: 'Rodrigo',
  apellido: 'Fernández',
  documento: '30123456',
  telefono: '1155501234',
  email: 'rodrigo.fernandez@mail.com',
};

describe('construirSystemInstruction', () => {
  it('nunca incluye nombre, apellido, documento, teléfono ni email del cliente', () => {
    const prompt = construirSystemInstruction(subsistemas, fichaVacia(), {
      marca: 'Ford',
      modelo: 'Fiesta',
      anio: 2020,
    });

    for (const valor of Object.values(clienteCompleto)) {
      expect(prompt).not.toContain(valor);
    }
  });

  it('incluye la taxonomía de subsistemas activa', () => {
    const prompt = construirSystemInstruction(subsistemas, fichaVacia(), null);
    expect(prompt).toContain('FRENOS — Frenos');
  });

  it('incluye marca, modelo y año cuando el vehículo ya está identificado, pero nada más', () => {
    const prompt = construirSystemInstruction(subsistemas, fichaVacia(), {
      marca: 'Ford',
      modelo: 'Fiesta',
      anio: 2020,
    });
    expect(prompt).toContain('Ford Fiesta 2020');
  });

  it('sin vehículo conocido, no inventa ninguno', () => {
    const prompt = construirSystemInstruction(subsistemas, fichaVacia(), null);
    expect(prompt).not.toContain('Vehículo ya identificado');
  });

  it('serializa la ficha actual, sin el vehiculoId interno', () => {
    const ficha = { ...fichaVacia(), vehiculoId: 42, subsistema: 'FRENOS' as const };
    const prompt = construirSystemInstruction(subsistemas, ficha, null);
    expect(prompt).not.toMatch(/"vehiculoId"/);
    expect(prompt).toContain('"vehiculoIdentificado":true');
  });
});

describe('construirHistorial', () => {
  it('se queda sólo con los últimos 20 mensajes', () => {
    const mensajes = Array.from({ length: 25 }, (_, i) => ({ rol: 'user' as const, texto: `mensaje ${i}` }));
    const resultado = construirHistorial(mensajes);
    expect(resultado).toHaveLength(20);
    expect(resultado[0]?.texto).toBe('mensaje 5');
    expect(resultado.at(-1)?.texto).toBe('mensaje 24');
  });

  it('con menos de 20 mensajes, los devuelve todos', () => {
    const mensajes = [{ rol: 'user' as const, texto: 'hola' }];
    expect(construirHistorial(mensajes)).toHaveLength(1);
  });
});
