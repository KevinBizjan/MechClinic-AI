import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from '../env';

// Valores del .env.example.
const desarrollo = {
  NODE_ENV: 'development',
  PORT: '3000',
  APP_URL: 'http://localhost:5173',
  DATABASE_URL: 'postgres://postgres:postgres@localhost:5432/taller',
  JWT_ACCESS_SECRET: 'desarrollo-no-usar-en-produccion-0123456789abcdef',
  JWT_ACCESS_TTL: '15m',
  REFRESH_TTL_DAYS: '7',
  LOG_LEVEL: 'info',
  LLM_PROVIDER: 'fake',
  GEMINI_API_KEY: '',
  GEMINI_MODEL: '',
  S3_ENDPOINT: 'http://localhost:9000',
  S3_REGION: 'us-east-1',
  S3_BUCKET: 'adjuntos',
  S3_ACCESS_KEY: 'rustfsadmin',
  S3_SECRET_KEY: 'rustfsadmin',
  SEED_ADMIN_EMAIL: 'admin@taller.local',
  SEED_ADMIN_PASSWORD: 'admin-desarrollo-123',
  SMTP_URL: 'smtp://localhost:1025',
};

function problemasDe(origen: Record<string, string | undefined>): readonly string[] {
  try {
    parseEnv(origen);
  } catch (error) {
    if (error instanceof EnvError) return error.problemas;
    throw error;
  }
  return [];
}

describe('parseEnv', () => {
  it('acepta el .env.example y convierte los números', () => {
    const env = parseEnv(desarrollo);
    expect(env.PORT).toBe(3000);
    expect(env.REFRESH_TTL_DAYS).toBe(7);
    expect(env.NODE_ENV).toBe('development');
  });

  it('trata una variable vacía como no definida (GEMINI_API_KEY= en desarrollo)', () => {
    expect(parseEnv(desarrollo).GEMINI_API_KEY).toBeUndefined();
  });

  it('MAIL_FROM es opcional: sin ella los correos salen de MechClinic, con ella del remitente indicado', () => {
    expect(parseEnv(desarrollo).MAIL_FROM).toBe('MechClinic <no-reply@mechclinic.local>');
    expect(parseEnv({ ...desarrollo, MAIL_FROM: 'Taller Sur <avisos@tallersur.com>' }).MAIL_FROM).toBe(
      'Taller Sur <avisos@tallersur.com>',
    );
    expect(parseEnv({ ...desarrollo, MAIL_FROM: '' }).MAIL_FROM).toBe(
      'MechClinic <no-reply@mechclinic.local>',
    );
  });

  it('ignora variables ajenas del entorno (PATH, POSTGRES_PORT…)', () => {
    expect(problemasDe({ ...desarrollo, PATH: '/usr/bin', POSTGRES_PORT: '5433' })).toEqual([]);
  });

  it('nombra cada variable que falta y ninguna otra', () => {
    const { JWT_ACCESS_SECRET, SMTP_URL, ...incompleto } = desarrollo;
    expect(problemasDe(incompleto)).toEqual([
      'JWT_ACCESS_SECRET: falta la variable',
      'SMTP_URL: falta la variable',
    ]);
  });

  it('no tiene default para NODE_ENV: un olvido no puede caer en development', () => {
    const { NODE_ENV, ...sinEntorno } = desarrollo;
    expect(problemasDe(sinEntorno)).toEqual([expect.stringContaining('NODE_ENV: falta la variable')]);
  });

  it('rechaza valores mal formados', () => {
    const problemas = problemasDe({
      ...desarrollo,
      PORT: 'abc',
      DATABASE_URL: 'mysql://localhost/taller',
      JWT_ACCESS_TTL: '15 minutos',
      LLM_PROVIDER: 'openai',
    });
    expect(problemas.map((p) => p.split(':')[0])).toEqual(
      expect.arrayContaining(['PORT', 'DATABASE_URL', 'JWT_ACCESS_TTL', 'LLM_PROVIDER']),
    );
  });

  it('exige 32 caracteres para el secreto del JWT', () => {
    expect(problemasDe({ ...desarrollo, JWT_ACCESS_SECRET: 'corto' })).toEqual([
      expect.stringContaining('JWT_ACCESS_SECRET'),
    ]);
  });

  it('no incluye los valores en el mensaje de error (pueden ser secretos)', () => {
    const secreto = 'clave-que-no-debe-aparecer';
    const mensaje = new EnvError(
      problemasDe({
        ...desarrollo,
        DATABASE_URL: `mysql://usuario:${secreto}@localhost/taller`,
        JWT_ACCESS_SECRET: secreto,
      }),
    ).message;
    expect(mensaje).toContain('DATABASE_URL');
    expect(mensaje).not.toContain(secreto);
  });

  describe('en production', () => {
    const produccion = { ...desarrollo, NODE_ENV: 'production' };

    it('exige Gemini y S3, que en desarrollo son opcionales', () => {
      const { S3_BUCKET, ...sinBucket } = produccion;
      expect(problemasDe(sinBucket)).toEqual(
        expect.arrayContaining([
          'GEMINI_API_KEY: obligatoria en production',
          'S3_BUCKET: obligatoria en production',
        ]),
      );
    });

    it('acepta la configuración completa', () => {
      expect(problemasDe({ ...produccion, GEMINI_API_KEY: 'k', GEMINI_MODEL: 'm' })).toEqual([]);
    });
  });
});
