import type { RolUsuario } from '@taller/shared';
import { useLocation } from 'react-router';

const ROL_POR_PREFIJO: Record<string, RolUsuario> = {
  admin: 'ADMIN',
  taller: 'MECANICO',
  cliente: 'CLIENTE',
};

/**
 * Rol con el que se arma el marco. Sin sesión todavía (llega en M2-P5), sale del prefijo de la ruta;
 * con sesión saldrá del usuario, así un ADMIN ve su menú también en /taller/*.
 */
export function useRolDelMarco(): RolUsuario {
  const { pathname } = useLocation();
  return ROL_POR_PREFIJO[pathname.split('/')[1] ?? ''] ?? 'CLIENTE';
}
