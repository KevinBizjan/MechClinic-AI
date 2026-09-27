import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, NotFoundError } from '../errors/app-error';
import { traducirErrorPostgres } from '../errors/postgres';

// Errores que lanza express.json (body-parser) antes de llegar a la ruta.
function traducirErrorDelBody(error: unknown): AppError | null {
  const tipo = (error as { type?: unknown } | null)?.type;
  if (tipo === 'entity.parse.failed') {
    return new AppError(400, 'JSON_INVALIDO', 'El cuerpo de la request no es un JSON válido.');
  }
  if (tipo === 'entity.too.large') {
    return new AppError(
      413,
      'CUERPO_DEMASIADO_GRANDE',
      'El cuerpo de la request supera el tamaño permitido.',
    );
  }
  return null;
}

export const rutaNoEncontrada: RequestHandler = (req) => {
  throw new NotFoundError(`No existe la ruta ${req.method} ${req.path}.`);
};

/** Único punto que arma respuestas de error: { status, code, message, details } (docs/02 §7.3). */
export const errorHandler: ErrorRequestHandler = (error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const conocido =
    error instanceof AppError ? error : (traducirErrorPostgres(error) ?? traducirErrorDelBody(error));
  if (conocido) {
    const { status, code, message, details } = conocido;
    res.status(status).json({ status, code, message, details });
    return;
  }

  // pino-http loguea `res.err` con el stack al cerrar la request; al cliente solo le llega el requestId.
  res.err = error instanceof Error ? error : new Error(String(error));
  res.status(500).json({
    status: 500,
    code: 'ERROR_INTERNO',
    message: 'Ocurrió un error inesperado. Si persiste, informá el código de la request.',
    details: null,
    requestId: req.id,
  });
};
