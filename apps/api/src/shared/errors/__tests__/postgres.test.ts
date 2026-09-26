import { describe, expect, it } from 'vitest';
import { datosErrorPostgres, traducirErrorPostgres } from '../postgres';

const errorPg = (code: string, constraint?: string) =>
  Object.assign(new Error('error de pg'), { code, constraint });
// Drizzle envuelve el error de pg en `cause`.
const envuelto = (causa: Error) => new Error('Failed query: insert into …', { cause: causa });

describe('datosErrorPostgres', () => {
  it('lee el SQLSTATE y la constraint del error de pg, envuelto o no', () => {
    const pg = errorPg('23505', 'vehiculos_patente_key');
    const esperado = { code: '23505', constraint: 'vehiculos_patente_key' };
    expect(datosErrorPostgres(pg)).toEqual(esperado);
    expect(datosErrorPostgres(envuelto(pg))).toEqual(esperado);
  });

  it('devuelve un objeto vacío si no es un error', () => {
    expect(datosErrorPostgres(null)).toEqual({});
    expect(datosErrorPostgres('texto')).toEqual({});
  });
});

describe('traducirErrorPostgres', () => {
  it.each([
    ['23505', 'vehiculos_patente_key', 409, 'DUPLICADO', { constraint: 'vehiculos_patente_key' }],
    ['23P01', 'ex_turno_sin_superposicion', 409, 'TURNO_SUPERPUESTO', null],
    ['23P01', 'ex_titularidad_sin_solape', 409, 'TITULARIDAD_SUPERPUESTA', null],
    ['23P01', 'ex_otra', 409, 'CONFLICTO', null],
    ['23503', 'turnos_vehiculo_id_fkey', 422, 'REFERENCIA_INVALIDA', null],
    ['23514', 'vehiculos_anio_check', 422, 'REGLA_VIOLADA', { constraint: 'vehiculos_anio_check' }],
  ])('%s (%s) → %i %s', (sqlstate, constraint, status, code, details) => {
    for (const error of [errorPg(sqlstate, constraint), envuelto(errorPg(sqlstate, constraint))]) {
      expect(traducirErrorPostgres(error)).toMatchObject({ status, code, details });
    }
  });

  it('el turno superpuesto explica que el horario ya no está disponible', () => {
    expect(traducirErrorPostgres(errorPg('23P01', 'ex_turno_sin_superposicion'))?.message).toBe(
      'El horario elegido ya no está disponible.',
    );
  });

  it('devuelve null para cualquier otro error', () => {
    expect(traducirErrorPostgres(errorPg('23502', 'x'))).toBeNull();
    expect(traducirErrorPostgres(new Error('otra cosa'))).toBeNull();
  });
});
