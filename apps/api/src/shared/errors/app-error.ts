// Jerarquía de errores de la API (docs/02 §7.3). El errorHandler la convierte en { status, code, message, details }.

export interface OpcionesError {
  code?: string;
  details?: unknown;
}

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown = null,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(
    message = 'Los datos enviados no son válidos.',
    { code = 'VALIDACION', details }: OpcionesError = {},
  ) {
    super(400, code, message, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(
    message = 'Tenés que iniciar sesión.',
    { code = 'NO_AUTENTICADO', details }: OpcionesError = {},
  ) {
    super(401, code, message, details);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'No tenés permiso para esta acción.',
    { code = 'PROHIBIDO', details }: OpcionesError = {},
  ) {
    super(403, code, message, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'El recurso no existe.', { code = 'NO_ENCONTRADO', details }: OpcionesError = {}) {
    super(404, code, message, details);
  }
}

export class ConflictError extends AppError {
  constructor(
    message = 'La operación entra en conflicto con el estado actual.',
    { code = 'CONFLICTO', details }: OpcionesError = {},
  ) {
    super(409, code, message, details);
  }
}

export class BusinessRuleError extends AppError {
  constructor(
    message = 'La operación no cumple una regla del negocio.',
    { code = 'REGLA_NEGOCIO', details }: OpcionesError = {},
  ) {
    super(422, code, message, details);
  }
}
