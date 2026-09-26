import type { RolUsuario } from '@taller/shared';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { NavLink } from 'react-router';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import { INICIO_POR_ROL } from '../navegacion';
import { SeccionesMenu, TarjetaUsuario } from './MenuLateral';

/** Menú del taller y del admin en móvil (movil/m-menu.png): panel oscuro de 316 px sobre fondo atenuado. */
export function MenuMovil({ rol }: { rol: RolUsuario }) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = () => setAbierto(false);

  return (
    <Sheet open={abierto} onOpenChange={setAbierto}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Abrir el menú" className="-ml-2 text-ink">
          <Menu className="size-6" aria-hidden="true" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        showCloseButton={false}
        aria-describedby={undefined}
        className="w-[316px] max-w-[85vw] gap-0 border-lateral-borde bg-lateral px-3.5 py-4 sm:max-w-[316px]"
      >
        <SheetTitle className="sr-only">Menú</SheetTitle>
        <div className="flex items-center justify-between">
          <NavLink
            to={INICIO_POR_ROL[rol]}
            onClick={cerrar}
            aria-label="Ir al inicio"
            className="rounded-control px-2"
          >
            <Logo />
          </NavLink>
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Cerrar el menú"
              className="text-lateral-texto hover:bg-lateral-hover hover:text-white"
            >
              <X className="size-5" aria-hidden="true" />
            </Button>
          </SheetClose>
        </div>
        <div className="mt-5 rounded-card border border-lateral-borde bg-lateral-tarjeta p-2">
          <TarjetaUsuario rol={rol} />
        </div>
        <nav aria-label="Menú principal" className="mt-5 flex-1 overflow-y-auto">
          <SeccionesMenu rol={rol} onNavegar={cerrar} sinInicio />
        </nav>
      </SheetContent>
    </Sheet>
  );
}
