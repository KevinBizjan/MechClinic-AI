import { ipKeyGenerator, type RateLimitExceededEventHandler, rateLimit } from 'express-rate-limit';
import { AppError } from '../errors/app-error';

// Límites de docs/02 §8. Store en memoria: hay una sola instancia de la API. Se crean dentro de `crearApp`,
// así cada app (y cada test) arranca con los contadores en cero.

const UN_MINUTO = 60_000;

const rechazar =
  (code: string, message: string): RateLimitExceededEventHandler =>
  (_req, _res, next) => {
    next(new AppError(429, code, message));
  };

export const limiteGeneral = () =>
  rateLimit({
    windowMs: UN_MINUTO,
    limit: 300,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: rechazar(
      'DEMASIADAS_SOLICITUDES',
      'Demasiadas solicitudes. Esperá un momento y probá de nuevo.',
    ),
  });

const emailDelBody = (body: unknown): string => {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
};

/** 5 intentos fallidos por minuto por IP y email: frena la fuerza bruta sin bloquear a todo un NAT. */
export const limiteLogin = () =>
  rateLimit({
    windowMs: UN_MINUTO,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => `${ipKeyGenerator(req.ip ?? '')}|${emailDelBody(req.body)}`,
    handler: rechazar('DEMASIADOS_INTENTOS', 'Demasiados intentos. Esperá 60 segundos y probá de nuevo.'),
  });
