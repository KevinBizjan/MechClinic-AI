import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import pino, { type Logger } from 'pino';
import { type Options, pinoHttp } from 'pino-http';
import type { Env } from '../config/env';

// Redacción obligatoria de CLAUDE.md §6: credenciales, cookies y tokens nunca llegan al log.
const REDACTAR = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  '*.password',
  'passwordTemporal',
  '*.passwordTemporal',
  'token',
  '*.token',
];

export function crearLogger(nivel: Env['LOG_LEVEL']): Logger {
  return pino({ level: nivel, redact: { paths: REDACTAR, censor: '[REDACTADO]' } });
}

export const HEADER_REQUEST_ID = 'X-Request-Id';

// Se acepta el id de un proxy solo con un formato acotado, para que no inyecte texto arbitrario en el log.
const REQUEST_ID_VALIDO = /^[A-Za-z0-9._-]{8,64}$/;

function generarRequestId(req: IncomingMessage, res: ServerResponse): string {
  const entrante = req.headers[HEADER_REQUEST_ID.toLowerCase()];
  const id = typeof entrante === 'string' && REQUEST_ID_VALIDO.test(entrante) ? entrante : randomUUID();
  res.setHeader(HEADER_REQUEST_ID, id);
  return id;
}

// Los healthchecks de Docker corren cada pocos segundos: loguearlos taparía el resto.
const SIN_AUTOLOG = new Set(['/api/health', '/api/ready']);

export function crearLoggerHttp(logger: Logger) {
  const opciones: Options = {
    logger,
    genReqId: generarRequestId,
    customLogLevel: (_req, res, error) => {
      if (error || res.statusCode >= 500) return 'error';
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
    autoLogging: { ignore: (req) => SIN_AUTOLOG.has(req.url?.split('?')[0] ?? '') },
  };
  return pinoHttp(opciones);
}
