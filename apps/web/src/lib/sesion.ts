import type { SesionDTO, UsuarioSesionDTO } from '@taller/shared';
import { useSyncExternalStore } from 'react';

export type EstadoSesion =
  | { estado: 'cargando'; usuario: null }
  /** `porLogout`: la cerró el usuario; el guard no recuerda la página para "volver después" al ingresar. */
  | { estado: 'anonima'; usuario: null; porLogout: boolean }
  | { estado: 'autenticada'; usuario: UsuarioSesionDTO };

// ADR-005 y CLAUDE.md §6: el access token vive sólo en memoria, nunca en localStorage ni sessionStorage.
// Al recargar la página se pierde a propósito y se recupera con el refresh silencioso (cookie httpOnly).
let accessToken: string | null = null;
let actual: EstadoSesion = { estado: 'cargando', usuario: null };
const oyentes = new Set<() => void>();

function publicar(nuevo: EstadoSesion): void {
  actual = nuevo;
  for (const avisar of oyentes) avisar();
}

export function guardarSesion({ accessToken: token, usuario }: SesionDTO): void {
  accessToken = token;
  publicar({ estado: 'autenticada', usuario });
}

/**
 * Deja la sesión anónima: el guard de la ruta actual lleva al ingreso. Tras un logout no se recuerda la página,
 * para que quien ingrese después en el mismo equipo empiece en su inicio.
 */
export function limpiarSesion({ porLogout = false }: { porLogout?: boolean } = {}): void {
  accessToken = null;
  publicar({ estado: 'anonima', usuario: null, porLogout });
}

export const obtenerAccessToken = (): string | null => accessToken;

export const leerSesion = (): EstadoSesion => actual;

function suscribir(avisar: () => void): () => void {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
}

export function useSesion(): EstadoSesion {
  return useSyncExternalStore(suscribir, leerSesion, leerSesion);
}

/** Usuario de una pantalla protegida: `RequiereSesion` garantiza que la sesión está iniciada. */
export function useUsuarioActual(): UsuarioSesionDTO {
  const sesion = useSesion();
  if (sesion.estado !== 'autenticada') throw new Error('useUsuarioActual se usó fuera de RequiereSesion.');
  return sesion.usuario;
}

/** Sólo para tests: vuelve al estado inicial, antes del refresh silencioso. */
export function reiniciarSesion(): void {
  accessToken = null;
  publicar({ estado: 'cargando', usuario: null });
}
