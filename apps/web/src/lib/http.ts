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

interface OpcionesSubida<S extends z.ZodType> {
  schema?: S;
  /** Fracción enviada (0 a 1), para la barra de progreso: `fetch` no informa el avance de un envío. */
  onProgreso?: (fraccion: number) => void;
  signal?: AbortSignal;
}

interface RespuestaXhr {
  status: number;
  cuerpo: unknown;
  headers: { requestId: string | null; reintentarEn: string | null };
}

function enviarFormulario(
  ruta: string,
  datos: FormData,
  { onProgreso, signal }: OpcionesSubida<z.ZodType>,
): Promise<RespuestaXhr> {
  return new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${BASE}${ruta}`);
    xhr.setRequestHeader('Accept', 'application/json');
    // Sin Content-Type: el navegador arma el multipart con su boundary.
    const token = obtenerAccessToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (evento) => {
      if (evento.lengthComputable) onProgreso?.(evento.loaded / evento.total);
    };
    xhr.onload = () => {
      let cuerpo: unknown = null;
      try {
        cuerpo = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        cuerpo = null;
      }
      resolver({
        status: xhr.status,
        cuerpo,
        headers: {
          requestId: xhr.getResponseHeader('X-Request-Id'),
          reintentarEn: xhr.getResponseHeader('Retry-After'),
        },
      });
    };
    const sinConexion = () =>
      rechazar(
        new ErrorApi(
          0,
          'SIN_CONEXION',
          'No pudimos conectar con el servidor. Revisá tu conexión y reintentá.',
          null,
          null,
          null,
        ),
      );
    xhr.onerror = sinConexion;
    xhr.onabort = sinConexion;
    signal?.addEventListener('abort', () => xhr.abort());
    xhr.send(datos);
  });
}

/**
 * Sube un `FormData` (multipart) con el mismo Bearer y la misma renovación de sesión que `http()`, informando el
 * progreso. Ante un 401 renueva la sesión y reintenta una sola vez.
 */
export async function subirArchivo<S extends z.ZodType = z.ZodUnknown>(
  ruta: string,
  datos: FormData,
  opciones: OpcionesSubida<S> = {},
): Promise<z.output<S>> {
  let respuesta = await enviarFormulario(ruta, datos, opciones);
  if (respuesta.status === 401) {
    respuesta = (await refrescarSesion()) ? await enviarFormulario(ruta, datos, opciones) : respuesta;
    if (respuesta.status === 401) limpiarSesion();
  }
  if (respuesta.status < 200 || respuesta.status >= 300) {
    const { code, message, details } = (respuesta.cuerpo ?? {}) as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
    };
    const reintentar = Number(respuesta.headers.reintentarEn);
    throw new ErrorApi(
      respuesta.status,
      typeof code === 'string' ? code : 'ERROR_INESPERADO',
      typeof message === 'string' ? message : 'Ocurrió un error inesperado.',
      details ?? null,
      respuesta.headers.requestId,
      Number.isFinite(reintentar) && reintentar > 0 ? reintentar : null,
    );
  }
  return (opciones.schema ? opciones.schema.parse(respuesta.cuerpo) : respuesta.cuerpo) as z.output<S>;
}
