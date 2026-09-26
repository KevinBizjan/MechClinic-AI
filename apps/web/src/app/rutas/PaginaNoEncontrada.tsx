import { Link, useLocation } from 'react-router';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';

/** 404 de acceso/no-encontrada.png: fuera del marco, con la ruta pedida a la vista. */
export function PaginaNoEncontrada() {
  const { pathname } = useLocation();
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-16 items-center border-b border-line bg-surface px-7">
        <Link to="/" aria-label="Ir al inicio" className="rounded-control">
          <Logo variante="claro" />
        </Link>
      </header>
      <main className="flex flex-1 flex-col items-center justify-center px-4 py-12 text-center">
        <p
          className="font-mono text-[88px] leading-none font-semibold text-ink sm:text-[96px]"
          aria-hidden="true"
        >
          404
        </p>
        <h1 className="mt-5 font-display text-2xl font-semibold text-ink">No encontramos esa página</h1>
        <code className="mt-4 max-w-full truncate rounded-compacto border border-line bg-surface px-3 py-1.5 font-mono text-[13px] text-ink">
          {pathname}
        </code>
        <p className="mt-4 max-w-[520px] text-[14.5px] leading-relaxed text-ink-2">
          Puede que el enlace esté mal escrito o que ya no exista. Si llegaste desde un mensaje o un correo,
          pedile al taller que te lo envíe de nuevo.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2.5">
          <Button asChild>
            <Link to="/">Volver al inicio</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/login">Ingresar con otra cuenta</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
