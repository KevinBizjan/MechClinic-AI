import { zodResolver } from '@hookform/resolvers/zod';
import { type AccesoWebInput, accesoWebSchema, type ClienteDTO } from '@taller/shared';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import type { PasswordTemporal } from '@/components/DialogoPasswordTemporal';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useHabilitarAccesoWeb } from '../api';
import { nombreCompleto } from './DialogoCliente';

interface DialogoAccesoWebProps {
  cliente: ClienteDTO | null;
  onCerrar: () => void;
  onHabilitado: (temporal: PasswordTemporal) => void;
}

/** "Habilitar acceso web" (decisión #3): crea la cuenta CLIENTE con una temporal. Sin imagen propia. */
export function DialogoAccesoWeb({ cliente, onCerrar, onHabilitado }: DialogoAccesoWebProps) {
  return (
    <Dialog open={cliente !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[480px] rounded-modal p-7 shadow-modal">
        {cliente && <FormularioAccesoWeb cliente={cliente} onCerrar={onCerrar} onHabilitado={onHabilitado} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioAccesoWeb({
  cliente,
  onCerrar,
  onHabilitado,
}: {
  cliente: ClienteDTO;
  onCerrar: () => void;
  onHabilitado: (temporal: PasswordTemporal) => void;
}) {
  const habilitar = useHabilitarAccesoWeb();
  const form = useForm<AccesoWebInput>({
    resolver: zodResolver(accesoWebSchema),
    mode: 'onTouched',
    defaultValues: { email: cliente.email ?? '' },
  });

  const alFallar = (error: unknown) => {
    if (error instanceof ErrorApi && error.code === 'EMAIL_EN_USO') {
      form.setError('email', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    aplicarErroresDeCampo(form, error);
  };

  const guardar = form.handleSubmit((datos) => {
    habilitar.mutate(
      { id: cliente.id, datos },
      {
        onSuccess: ({ passwordTemporal }) => {
          onCerrar();
          onHabilitado({
            nombre: nombreCompleto(cliente),
            password: passwordTemporal,
            detalle: 'El cliente puede cambiarla desde "Mi cuenta".',
          });
          habilitar.reset();
        },
        onError: alFallar,
      },
    );
  });

  const error = habilitar.error;
  const vaALosCampos = error instanceof ErrorApi && error.code === 'EMAIL_EN_USO';

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          Habilitar acceso web a {nombreCompleto(cliente)}
        </DialogTitle>
        <DialogDescription className="text-ink-2">
          Se crea una cuenta con una contraseña temporal que se muestra una sola vez. Entregásela en persona.
        </DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <CampoTexto control={form.control} name="email" etiqueta="Email" type="email" autoComplete="off" />
          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={habilitar.isPending}>
              Habilitar acceso web
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
