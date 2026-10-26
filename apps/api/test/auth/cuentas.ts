import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { hashClave } from '../../src/shared/claves';
import { crearCliente, crearEmpleado, crearUsuario } from '../factories';

export const CLAVE = 'clave-de-prueba-1';

// bcrypt con costo 12 tarda: se calcula una vez por archivo de tests.
let hash: Promise<string> | undefined;
const hashDeClave = () => {
  hash ??= hashClave(CLAVE);
  return hash;
};

export async function crearCuentaEmpleado(rol: 'ADMIN' | 'MECANICO' = 'ADMIN', { activo = true } = {}) {
  const usuario = await crearUsuario({ rol, activo, passwordHash: await hashDeClave() });
  const empleado = await crearEmpleado({ usuarioId: usuario.id, nombre: 'Ana', apellido: 'Gómez' });
  return { usuario, empleado };
}

export async function crearCuentaCliente() {
  const usuario = await crearUsuario({ rol: 'CLIENTE', passwordHash: await hashDeClave() });
  const cliente = await crearCliente({ usuarioId: usuario.id, nombre: 'Marcos', apellido: 'Ledesma' });
  return { usuario, cliente };
}

export const login = (app: Express, email: string, password = CLAVE) =>
  request(app).post('/api/v1/auth/login').send({ email, password });

/** Access token de una cuenta ya creada con `crearCuenta*` (su clave es siempre `CLAVE`). */
export async function tokenDe(app: Express, email: string): Promise<string> {
  const res = await login(app, email);
  return res.body.accessToken;
}

/** Cliente HTTP de un recurso (`/api/v1/<base>`) con el Bearer ya puesto. */
export const conSesion = (app: Express, token: string, base: string) => {
  const url = (ruta: string) => `/api/v1/${base}${ruta}`;
  const autenticada = (peticion: request.Test) => peticion.set('Authorization', `Bearer ${token}`);
  return {
    get: (ruta = '') => autenticada(request(app).get(url(ruta))),
    post: (ruta = '', body?: object) => autenticada(request(app).post(url(ruta))).send(body),
    put: (ruta: string, body?: object) => autenticada(request(app).put(url(ruta))).send(body),
    patch: (ruta: string, body?: object) => autenticada(request(app).patch(url(ruta))).send(body),
    delete: (ruta: string) => autenticada(request(app).delete(url(ruta))),
  };
};

/** `refresh_token=<valor>` tal como lo reenvía el navegador, sacado del Set-Cookie de la respuesta. */
export function cookieRefresh(res: Response): string {
  const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  const cookie = setCookie.find((valor) => valor.startsWith('refresh_token='));
  if (!cookie) throw new Error('La respuesta no trae la cookie refresh_token.');
  return cookie.split(';')[0] ?? '';
}

export const valorCookie = (cookie: string): string => cookie.slice('refresh_token='.length);

export const refrescar = (app: Express, cookie?: string) => {
  const peticion = request(app).post('/api/v1/auth/refresh');
  return cookie ? peticion.set('Cookie', cookie) : peticion;
};
