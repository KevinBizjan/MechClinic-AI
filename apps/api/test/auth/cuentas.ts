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
