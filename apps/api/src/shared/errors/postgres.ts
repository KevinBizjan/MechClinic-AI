import { AppError } from './app-error';

export interface DatosErrorPostgres {
  code?: string;
  constraint?: string;
}

/** SQLSTATE y constraint de un error de Postgres. Drizzle envuelve el error de `pg` en `cause`. */
export function datosErrorPostgres(error: unknown): DatosErrorPostgres {
  if (typeof error !== 'object' || error === null) return {};
  const origen = (error as { cause?: unknown }).cause ?? error;
  if (typeof origen !== 'object' || origen === null) return {};
  const { code, constraint } = origen as DatosErrorPostgres;
  return { code, constraint };
}

// El 409 de cada EXCLUDE (migraciones 0002 y 0004) lleva un código propio para que la UI lo explique.
const EXCLUSIONES: Record<string, { code: string; message: string }> = {
  ex_turno_sin_superposicion: {
    code: 'TURNO_SUPERPUESTO',
    message: 'El horario elegido ya no está disponible.',
  },
  ex_titularidad_sin_solape: {
    code: 'TITULARIDAD_SUPERPUESTA',
    message: 'El vehículo ya tiene un titular en esas fechas.',
  },
};

/** Traduce los SQLSTATE de docs/02 §7.3 a un AppError; `null` si el error no es uno de ellos. */
export function traducirErrorPostgres(error: unknown): AppError | null {
  const { code, constraint } = datosErrorPostgres(error);
  switch (code) {
    case '23505':
      return new AppError(409, 'DUPLICADO', 'Ya existe un registro con esos datos.', { constraint });
    case '23P01': {
      const exclusion = constraint ? EXCLUSIONES[constraint] : undefined;
      return exclusion
        ? new AppError(409, exclusion.code, exclusion.message)
        : new AppError(409, 'CONFLICTO', 'La operación entra en conflicto con otro registro.');
    }
    // Sin details: el nombre de la FK revelaría relaciones del schema.
    case '23503':
      return new AppError(422, 'REFERENCIA_INVALIDA', 'Se hace referencia a un registro que no existe.');
    case '23514':
      return new AppError(422, 'REGLA_VIOLADA', 'Los datos no cumplen una regla del sistema.', {
        constraint,
      });
    default:
      return null;
  }
}
