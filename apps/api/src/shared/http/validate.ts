import type { Request, RequestHandler } from 'express';
import type { z } from 'zod';
import { ValidationError } from '../errors/app-error';

export interface Esquemas {
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
}

type Salida<S, PorDefecto> = S extends z.ZodType ? z.output<S> : PorDefecto;
type ParamsDe<E extends Esquemas> = Salida<E['params'], Request['params']>;
type QueryDe<E extends Esquemas> = Salida<E['query'], Request['query']>;
type BodyDe<E extends Esquemas> = Salida<E['body'], unknown>;

/** Request con los datos ya parseados por `validate(esquemas)`: el controlador los recibe tipados. */
export type RequestValidado<E extends Esquemas> = Request<ParamsDe<E>, unknown, BodyDe<E>, QueryDe<E>>;

export interface ErrorDeCampo {
  campo: string;
  mensaje: string;
}

const PARTES = ['params', 'query', 'body'] as const;

/**
 * Valida params, query y body con Zod (docs/02 §7.2) y deja en `req` los datos parseados y normalizados.
 * Devuelve el handler con esos tipos para que Express los infiera en los handlers siguientes de la ruta.
 */
export function validate<E extends Esquemas>(
  esquemas: E,
): RequestHandler<ParamsDe<E>, unknown, BodyDe<E>, QueryDe<E>> {
  return async (req, _res, next) => {
    const errores: ErrorDeCampo[] = [];
    const parseados: Partial<Record<(typeof PARTES)[number], unknown>> = {};

    for (const parte of PARTES) {
      const esquema = esquemas[parte];
      if (!esquema) continue;
      const resultado = await esquema.safeParseAsync(req[parte]);
      if (resultado.success) {
        parseados[parte] = resultado.data;
      } else {
        for (const issue of resultado.error.issues) {
          errores.push({ campo: [parte, ...issue.path.map(String)].join('.'), mensaje: issue.message });
        }
      }
    }

    if (errores.length > 0) throw new ValidationError(undefined, { details: errores });

    if ('params' in parseados) req.params = parseados.params as ParamsDe<E>;
    if ('body' in parseados) req.body = parseados.body as BodyDe<E>;
    // En Express 5 `req.query` es un getter del prototipo: se tapa con una propiedad propia de la instancia.
    if ('query' in parseados) {
      Object.defineProperty(req, 'query', { value: parseados.query, writable: true, configurable: true });
    }
    next();
  };
}
