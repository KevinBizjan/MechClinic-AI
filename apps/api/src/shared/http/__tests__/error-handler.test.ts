import express from 'express';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import {
  AppError,
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../errors/app-error';
import { crearLoggerHttp, HEADER_REQUEST_ID } from '../../logger';
import { errorHandler } from '../error-handler';

function appQueLanza(error: unknown) {
  const app = express();
  app.use(crearLoggerHttp(pino({ level: 'silent' })));
  app.get('/sincrono', () => {
    throw error;
  });
  app.get('/asincrono', async () => {
    await Promise.resolve();
    throw error;
  });
  app.use(errorHandler);
  return app;
}

const errorPg = (code: string, constraint: string) =>
  new Error('Failed query', { cause: Object.assign(new Error('error de pg'), { code, constraint }) });

describe('errorHandler', () => {
  it.each([
    [new ValidationError(), 400, 'VALIDACION'],
    [new UnauthorizedError(), 401, 'NO_AUTENTICADO'],
    [new ForbiddenError(), 403, 'PROHIBIDO'],
    [new NotFoundError(), 404, 'NO_ENCONTRADO'],
    [new ConflictError(), 409, 'CONFLICTO'],
    [new BusinessRuleError(), 422, 'REGLA_NEGOCIO'],
  ])('%s → %i %s con el formato estándar', async (error, status, code) => {
    const res = await request(appQueLanza(error)).get('/sincrono');
    expect(res.status).toBe(status);
    expect(res.body).toEqual({ status, code, message: error.message, details: null });
  });

  it('respeta el code y los details propios de un error', async () => {
    const error = new ConflictError('La patente ya existe.', {
      code: 'PATENTE_EXISTENTE',
      details: { patente: 'ABC123' },
    });
    const res = await request(appQueLanza(error)).get('/sincrono');
    expect(res.body).toEqual({
      status: 409,
      code: 'PATENTE_EXISTENTE',
      message: 'La patente ya existe.',
      details: { patente: 'ABC123' },
    });
  });

  it('atrapa los errores de handlers async (Express 5)', async () => {
    const res = await request(appQueLanza(new NotFoundError())).get('/asincrono');
    expect(res.status).toBe(404);
  });

  it.each([
    ['23505', 'vehiculos_patente_key', 409, 'DUPLICADO'],
    ['23P01', 'ex_turno_sin_superposicion', 409, 'TURNO_SUPERPUESTO'],
    ['23P01', 'ex_titularidad_sin_solape', 409, 'TITULARIDAD_SUPERPUESTA'],
    ['23503', 'turnos_vehiculo_id_fkey', 422, 'REFERENCIA_INVALIDA'],
    ['23514', 'vehiculos_anio_check', 422, 'REGLA_VIOLADA'],
  ])('traduce el SQLSTATE %s (%s) a %i %s', async (sqlstate, constraint, status, code) => {
    const res = await request(appQueLanza(errorPg(sqlstate, constraint))).get('/asincrono');
    expect(res.status).toBe(status);
    expect(res.body).toMatchObject({ status, code });
  });

  it('un error inesperado da 500 genérico con el requestId y sin filtrar el mensaje', async () => {
    const res = await request(appQueLanza(new Error('detalle interno con datos sensibles'))).get('/sincrono');
    expect(res.status).toBe(500);
    expect(res.body).toMatchObject({ status: 500, code: 'ERROR_INTERNO', details: null });
    expect(res.body.requestId).toBe(res.headers[HEADER_REQUEST_ID.toLowerCase()]);
    expect(JSON.stringify(res.body)).not.toContain('detalle interno');
  });

  it('un valor lanzado que no es Error también da 500', async () => {
    const res = await request(appQueLanza('texto suelto')).get('/sincrono');
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('ERROR_INTERNO');
  });

  it('un AppError instanciado directamente usa su status', async () => {
    const res = await request(appQueLanza(new AppError(503, 'BD_NO_DISPONIBLE', 'Sin base.'))).get(
      '/sincrono',
    );
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('BD_NO_DISPONIBLE');
  });
});
