import { sesionSchema } from '@taller/shared';
import type { z } from 'zod';
import { guardarSesion, limpiarSesion, obtenerAccessToken } from './sesion';

const BASE = '/api/v1';

export interface ErrorDeCampoApi {
  campo: string;
  mensaje: string;
}

/** Error de la API con el formato de docs/02 §7.3, más los headers que la UI muestra o respeta. */
export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details: unknown,
    /** Header X-Request-Id, para el estado de error (CLAUDE.md §7). */
    readonly requestId: string | null,
    /** Header Retry-After de un 429, en segundos. */
    readonly reintentarEn: number | null,
  ) {
    super(message);
    this.name = 'ErrorApi';
  }

  /** Errores por campo de un 400, con el nombre del campo del formulario (sin el prefijo "body."). */
  get erroresDeCampo(): ErrorDeCampoApi[] {
    if (!Array.isArray(this.details)) return [];
    return this.details
      .filter((d): d is ErrorDeCampoApi => typeof d?.campo === 'string' && typeof d?.mensaje === 'string')
      .map((d) => ({ campo: d.campo.replace(/^body\./, ''), mensaje: d.mensaje }));
  }
}

interface OpcionesHttp<S extends z.ZodType> {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  /** Rutas de auth: no llevan Bearer ni intentan renovar la sesión ante un 401. */
  publica?: boolean;
  /** Schema de la respuesta: el JSON se valida antes de usarse. */
  schema?: S;
}

async function enviar(ruta: string, { method = 'GET', body, publica }: OpcionesHttp<z.ZodType>) {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const token = obtenerAccessToken();
  if (token && !publica) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${BASE}${ruta}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      credentials: 'same-origin',
    });
  } catch {
    throw new ErrorApi(
      0,
      'SIN_CONEXION',
      'No pudimos conectar con el servidor. Revisá tu conexión y reintentá.',
      null,
      null,
      null,
    );
  }
}

function aErrorApi(respuesta: Response, cuerpo: unknown): ErrorApi {
  const { code, message, details } = (cuerpo ?? {}) as {
    code?: unknown;
    message?: unknown;
    details?: unknown;
  };
  const reintentar = Number(respuesta.headers.get('Retry-After'));
  return new ErrorApi(
    respuesta.status,
    typeof code === 'string' ? code : 'ERROR_INESPERADO',
    typeof message === 'string' ? message : 'Ocurrió un error inesperado.',
    details ?? null,
    respuesta.headers.get('X-Request-Id'),
    Number.isFinite(reintentar) && reintentar > 0 ? reintentar : null,
  );
}

async function procesar<S extends z.ZodType>(respuesta: Response, schema?: S): Promise<z.output<S>> {
  const cuerpo: unknown = respuesta.status === 204 ? null : await respuesta.json().catch(() => null);
  if (!respuesta.ok) throw aErrorApi(respuesta, cuerpo);
  return (schema ? schema.parse(cuerpo) : cuerpo) as z.output<S>;
}

/**
 * Cliente de la API (docs/02 §12). Adjunta el access token en memoria; ante un 401 renueva la sesión una sola
 * vez y reintenta, y si no puede renovarla la cierra.
 */
export async function http<S extends z.ZodType = z.ZodUnknown>(
  ruta: string,
  opciones: OpcionesHttp<S> = {},
): Promise<z.output<S>> {
  let respuesta = await enviar(ruta, opciones);
  if (respuesta.status === 401 && !opciones.publica) {
    respuesta = (await refrescarSesion()) ? await enviar(ruta, opciones) : respuesta;
    if (respuesta.status === 401) limpiarSesion();
  }
  return procesar(respuesta, opciones.schema);
}

/**
 * Descarga un archivo binario (PDF) con el mismo Bearer y la misma renovación de sesión que `http()`, pero sin
 * pasar por `procesar` (que espera JSON): una respuesta ok se resuelve a un `Blob`.
 */
export async function descargarArchivo(ruta: string): Promise<Blob> {
  let respuesta = await enviar(ruta, {});
  if (respuesta.status === 401) {
    respuesta = (await refrescarSesion()) ? await enviar(ruta, {}) : respuesta;
    if (respuesta.status === 401) limpiarSesion();
  }
  if (!respuesta.ok) {
    const cuerpo: unknown = await respuesta.json().catch(() => null);
    throw aErrorApi(respuesta, cuerpo);
  }
  return respuesta.blob();
}

let refrescoEnCurso: Promise<boolean> | null = null;

/**
 * Renueva la sesión con la cookie de refresh. Single-flight: las llamadas simultáneas (varias requests con el
 * token vencido, o el doble montaje de StrictMode) comparten la misma promesa. Dos refresh con la misma cookie
 * se tomarían como reuso y la API cerraría todas las sesiones del usuario (ADR-005).
 */
export function refrescarSesion(): Promise<boolean> {
  refrescoEnCurso ??= (async () => {
    try {
      guardarSesion(await http('/auth/refresh', { method: 'POST', publica: true, schema: sesionSchema }));
      return true;
    } catch (error) {
      if (!(error instanceof ErrorApi)) throw error;
      // Sin cookie, vencida, revocada o sin conexión: la sesión queda anónima y el guard lleva al ingreso.
      limpiarSesion();
      return false;
    } finally {
      refrescoEnCurso = null;
    }
  })();
  return refrescoEnCurso;
}
