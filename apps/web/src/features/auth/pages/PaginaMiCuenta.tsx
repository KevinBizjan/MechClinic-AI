import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useCliente } from '@/features/clientes/api';
import { useUsuarioActual } from '@/lib/sesion';
import { useLogout } from '../api';
import { FormularioCambiarPassword } from '../components/FormularioCambiarPassword';
import { iniciales } from '../components/MenuUsuario';

/**
 * "Mi cuenta" del cliente (movil/m-cuenta.png), adelantada en M2-P5 para que en el celular pueda cerrar sesión.
 * M3-P6 suma el DNI a la tarjeta de datos.
 */
export function PaginaMiCuenta() {
  const usuario = useUsuarioActual();
  const logout = useLogout();
  const cliente = useCliente(usuario.clienteId);
  const nombre = [usuario.nombre, usuario.apellido].filter(Boolean).join(' ');

  return (
    <div className="mx-auto flex max-w-[560px] flex-col gap-4">
      <section className="flex items-center gap-4 rounded-card border border-line bg-surface p-4 shadow-card">
        <span className="grid size-14 shrink-0 place-items-center rounded-full bg-aviso font-display text-lg font-bold text-white">
          {iniciales(usuario.nombre, usuario.apellido)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-lg font-semibold text-ink">{nombre}</p>
          {cliente.data && (
            <p className="truncate text-[13.5px] text-ink-2">
              {cliente.data.tipoDocumento} {cliente.data.nroDocumento}
            </p>
          )}
          <p className="truncate text-[13.5px] text-ink-2">{usuario.email}</p>
        </div>
      </section>
      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-4 font-display text-[17px] font-semibold text-ink">Cambiar contraseña</h2>
        <FormularioCambiarPassword />
      </section>
      <Button variant="outline" size="lg" className="w-full" onClick={() => logout.mutate()}>
        <LogOut aria-hidden="true" />
        Cerrar sesión
      </Button>
    </div>
  );
}
