import { describe, expect, it } from 'vitest';
import { construirSystemInstructionIntencion, construirSystemInstructionRedaccion } from '../prompt-builder';

// M8-P1: ni el paso 1 ni el paso 2 pueden filtrar datos personales del cliente, y el paso 2 sólo puede ver
// las filas que el backend ya decidió mostrar (nunca de otro vehículo: eso lo garantiza quien llama, no el
// prompt, pero el prompt tampoco puede tener ningún punto de entrada para ese dato).

const DATOS_PERSONALES = [
  'Marcos Ledesma',
  '30123456',
  '1155550000',
  'marcos@example.com',
  'juan.perez@example.com',
];

describe('construirSystemInstructionIntencion', () => {
  it('nunca incluye datos personales: la firma no los admite', () => {
    const instruccion = construirSystemInstructionIntencion();
    for (const dato of DATOS_PERSONALES) expect(instruccion).not.toContain(dato);
  });

  it('es estable (no depende de ningún dato de la conversación)', () => {
    expect(construirSystemInstructionIntencion()).toBe(construirSystemInstructionIntencion());
  });
});

describe('construirSystemInstructionRedaccion', () => {
  it('sólo incluye la pregunta y las filas que se le pasan, nada de un cliente o vehículo ajeno', () => {
    const filas = [
      { fecha: '2025-03-14', kmIngreso: 62_400, descripcion: 'Cambio de correa de distribución' },
    ];
    const instruccion = construirSystemInstructionRedaccion('¿cuándo se cambió la correa?', filas);

    expect(instruccion).toContain('¿cuándo se cambió la correa?');
    expect(instruccion).toContain('Cambio de correa de distribución');
    expect(instruccion).toContain('62400');
    for (const dato of DATOS_PERSONALES) expect(instruccion).not.toContain(dato);
  });

  it('con cero filas no agrega nada más que un array vacío', () => {
    const instruccion = construirSystemInstructionRedaccion('¿algo vencido?', []);
    expect(instruccion).toContain('Datos autorizados: []');
  });
});
