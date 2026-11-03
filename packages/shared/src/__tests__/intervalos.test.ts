import { describe, expect, it } from 'vitest';
import {
  adjuntoAltaSchema,
  intervaloAltaSchema,
  intervaloEdicionSchema,
  notaCorreccionAltaSchema,
} from '../index';

const base = { nombre: '  Correa de distribución ', subsistemaId: 1 };

describe('intervaloAltaSchema', () => {
  it('acepta sólo km, sólo meses o ambos, y recorta el nombre', () => {
    expect(intervaloAltaSchema.parse({ ...base, intervaloKm: 60_000 }).nombre).toBe('Correa de distribución');
    expect(intervaloAltaSchema.safeParse({ ...base, intervaloMeses: 48 }).success).toBe(true);
    expect(intervaloAltaSchema.safeParse({ ...base, intervaloKm: 60_000, intervaloMeses: 48 }).success).toBe(
      true,
    );
  });

  it('exige al menos km o meses, con el mensaje de la pantalla', () => {
    const sinNada = intervaloAltaSchema.safeParse({ ...base, intervaloKm: null, intervaloMeses: null });
    expect(sinNada.success).toBe(false);
    expect(sinNada.error?.issues[0]?.message).toBe('Completá al menos uno: km o meses.');
    expect(intervaloAltaSchema.safeParse(base).success).toBe(false);
  });

  it('rechaza ceros, negativos, decimales y un nombre vacío', () => {
    expect(intervaloAltaSchema.safeParse({ ...base, intervaloKm: 0 }).success).toBe(false);
    expect(intervaloAltaSchema.safeParse({ ...base, intervaloMeses: -1 }).success).toBe(false);
    expect(intervaloAltaSchema.safeParse({ ...base, intervaloKm: 10.5 }).success).toBe(false);
    expect(intervaloAltaSchema.safeParse({ ...base, nombre: '   ', intervaloKm: 1 }).success).toBe(false);
  });
});

describe('intervaloEdicionSchema', () => {
  it('es parcial pero no acepta un cuerpo vacío', () => {
    expect(intervaloEdicionSchema.safeParse({ activo: false }).success).toBe(true);
    expect(intervaloEdicionSchema.safeParse({}).success).toBe(false);
  });
});

describe('adjuntoAltaSchema', () => {
  it('valida el tipo y vuelve ausente una descripción vacía', () => {
    expect(adjuntoAltaSchema.parse({ tipo: 'FOTO_ANTES', descripcion: '  ' })).toEqual({
      tipo: 'FOTO_ANTES',
    });
    expect(adjuntoAltaSchema.safeParse({ tipo: 'VIDEO' }).success).toBe(false);
  });
});

describe('notaCorreccionAltaSchema', () => {
  it('el texto es obligatorio y está acotado', () => {
    expect(notaCorreccionAltaSchema.safeParse({ texto: ' ' }).success).toBe(false);
    expect(notaCorreccionAltaSchema.safeParse({ texto: 'x'.repeat(2001) }).success).toBe(false);
    expect(notaCorreccionAltaSchema.parse({ texto: ' Falta aclarar ' }).texto).toBe('Falta aclarar');
  });
});
