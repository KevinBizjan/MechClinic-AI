import { LogIn } from 'lucide-react';
import { Link } from 'react-router';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';

/** Placeholder de /login hasta M2-P5, que implementa el ingreso y el registro. */
export function IngresoPendiente() {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="flex h-16 items-center border-b border-line bg-surface px-7">
        <Logo variante="claro" />
      </header>
      <EstadoVacio
        icono={LogIn}
        titulo="El ingreso todavía no está disponible"
        texto="Se habilita en el hito M2-P5. Mientras tanto, podés recorrer los paneles de cada rol."
        acciones={
          <>
            <Button asChild variant="outline">
              <Link to="/admin">Administración</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/taller">Taller</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/cliente">Cliente</Link>
            </Button>
          </>
        }
      />
    </div>
  );
}
