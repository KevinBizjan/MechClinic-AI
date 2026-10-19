import { vi } from 'vitest';

export interface RespuestaFalsa {
  status: number;
  body?: unknown;
  headers?: Record<string, string>;
}

type Manejador = RespuestaFalsa | ((init: RequestInit) => RespuestaFalsa);

// La campana del header consulta los avisos en toda pantalla con marco: salvo que el test los simule, no hay ninguno.
const SIN_AVISOS: RespuestaFalsa = {
  status: 200,
  body: { data: [], meta: { page: 1, pageSize: 20, total: 0, noLeidas: 0 } },
};

/**
 * Reemplaza `fetch` por respuestas fijas por "MÉTODO /api/v1/ruta". Una request no simulada falla el test,
 * así ninguna llamada inesperada pasa desapercibida.
 */
export function simularApi(manejadores: Record<string, Manejador>) {
  const todos: Record<string, Manejador> = {
    'GET /api/v1/notificaciones?pageSize=20': SIN_AVISOS,
    ...manejadores,
  };
  const fetchFalso = vi.fn(async (url: string, init: RequestInit = {}) => {
    const clave = `${init.method ?? 'GET'} ${url}`;
    const manejador = todos[clave];
    if (!manejador) throw new Error(`Request no simulada: ${clave}`);
    const { status, body, headers } = typeof manejador === 'function' ? manejador(init) : manejador;
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', 'X-Request-Id': 'req-de-prueba', ...headers },
    });
  });
  vi.stubGlobal('fetch', fetchFalso);
  return fetchFalso;
}

/** Body JSON que recibió la request número `indice` a `clave`. */
export function bodyEnviado(fetchFalso: ReturnType<typeof simularApi>, clave: string, indice = 0): unknown {
  const llamadas = fetchFalso.mock.calls.filter(([url, init]) => `${init?.method ?? 'GET'} ${url}` === clave);
  const body = llamadas[indice]?.[1]?.body;
  return typeof body === 'string' ? JSON.parse(body) : undefined;
}
