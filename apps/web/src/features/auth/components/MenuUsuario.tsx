import { ChevronsUpDown, KeyRound, LogOut, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { DESCRIPCION_ROL } from '@/app/navegacion';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useUsuarioActual } from '@/lib/sesion';
import { useLogout } from '../api';
import { DialogoCambiarPassword } from './DialogoCambiarPassword';

export function iniciales(nombre: string, apellido: string | null): string {
  return `${nombre.charAt(0)}${apellido?.charAt(0) ?? ''}`.toUpperCase();
}

/** Tarjeta del usuario al pie del menú: abre "Cambiar contraseña" y "Cerrar sesión" (M2-P5). */
export function MenuUsuario() {
  const usuario = useUsuarioActual();
  const logout = useLogout();
  const [cambiandoPassword, setCambiandoPassword] = useState(false);
  const nombre = [usuario.nombre, usuario.apellido].filter(Boolean).join(' ');

  return (
    <>
      {/* modal={false}: con el menú modal, Radix deja el body bloqueado al abrir el diálogo desde un ítem. */}
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Menú de ${nombre}`}
            className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-lateral-hover"
          >
            <span className="grid size-[34px] shrink-0 place-items-center rounded-full bg-lateral-activo text-[13px] font-bold text-white">
              {iniciales(usuario.nombre, usuario.apellido)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-white">{nombre}</span>
              <span className="block truncate text-[12px] text-lateral-seccion">
                {DESCRIPCION_ROL[usuario.rol]}
              </span>
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-lateral-seccion" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-[232px] rounded-control p-1.5">
          <DropdownMenuLabel className="font-normal">
            <span className="block truncate text-sm font-semibold text-ink">{nombre}</span>
            <span className="block truncate text-[12.5px] text-ink-2">{usuario.email}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {usuario.rol === 'CLIENTE' && (
            <DropdownMenuItem asChild>
              <Link to="/cliente/cuenta">
                <UserRound aria-hidden="true" />
                Mi cuenta
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setCambiandoPassword(true)}>
            <KeyRound aria-hidden="true" />
            Cambiar contraseña
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => logout.mutate()}>
            <LogOut aria-hidden="true" />
            Cerrar sesión
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DialogoCambiarPassword abierto={cambiandoPassword} onAbiertoChange={setCambiandoPassword} />
    </>
  );
}
