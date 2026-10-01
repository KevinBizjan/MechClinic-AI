import { zodResolver } from '@hookform/resolvers/zod';
import {
  type EmpleadoAltaInput,
  type EmpleadoDTO,
  empleadoAltaSchema,
  type RolEmpleado,
} from '@taller/shared';
import { KeyRound } from 'lucide-react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import { Confirmacion } from '@/components/Confirmacion';
import type { PasswordTemporal } from '@/components/DialogoPasswordTemporal';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup } from '@/components/ui/radio-group';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useCrearEmpleado, useEditarEmpleado, useRestablecerPassword } from '../api';

const ROLES: { valor: RolEmpleado; titulo: string; detalle: string }[] = [
  { valor: 'MECANICO', titulo: 'Mecánico', detalle: 'Órdenes y presupuestos' },
  { valor: 'ADMIN', titulo: 'Admin', detalle: 'Todo el taller' },
];

export const nombreCompleto = (empleado: Pick<EmpleadoDTO, 'nombre' | 'apellido'>) =>
  `${empleado.nombre} ${empleado.apellido}`;

interface DialogoEmpleadoProps {
  /** `null`: alta. Con un empleado: edición. */
  empleado: EmpleadoDTO | null;
  abierto: boolean;
  esPropio: boolean;
  onCerrar: () => void;
  /** Alta o restablecimiento: la contraseña temporal se muestra en otro diálogo, una sola vez. */
  onPasswordTemporal: (temporal: PasswordTemporal) => void;
}

/** Alta y edición de empleado (app/usuarios-nuevo.png y usuarios-nuevo-errores.png). */
export function DialogoEmpleado({
  empleado,
  abierto,
  esPropio,
  onCerrar,
  onPasswordTemporal,
}: DialogoEmpleadoProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        {abierto && (
          <FormularioEmpleado
            empleado={empleado}
            esPropio={esPropio}
            onCerrar={onCerrar}
            onPasswordTemporal={onPasswordTemporal}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormularioEmpleado({
  empleado,
  esPropio,
  onCerrar,
  onPasswordTemporal,
}: Omit<DialogoEmpleadoProps, 'abierto'>) {
  const crear = useCrearEmpleado();
  const editar = useEditarEmpleado();
  const restablecer = useRestablecerPassword();
  const [confirmandoRestablecer, setConfirmandoRestablecer] = useState(false);
  const esAlta = empleado === null;
  const guardado = esAlta ? crear : editar;

  const form = useForm<EmpleadoAltaInput>({
    resolver: zodResolver(empleadoAltaSchema),
    mode: 'onTouched',
    defaultValues: {
      nombre: empleado?.nombre ?? '',
      apellido: empleado?.apellido ?? '',
      email: empleado?.email ?? '',
      rol: empleado?.rol ?? 'MECANICO',
    },
  });

  const alFallar = (error: unknown) => {
    if (error instanceof ErrorApi && error.code === 'EMAIL_EN_USO') {
      form.setError('email', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    aplicarErroresDeCampo(form, error);
  };

  const guardar = form.handleSubmit((datos) => {
    if (esAlta) {
      crear.mutate(datos, {
        onSuccess: ({ empleado: creado, passwordTemporal }) => {
          onCerrar();
          onPasswordTemporal({ nombre: nombreCompleto(creado), password: passwordTemporal });
          crear.reset();
        },
        onError: alFallar,
      });
    } else {
      editar.mutate({ id: empleado.id, cambios: datos }, { onSuccess: onCerrar, onError: alFallar });
    }
  });

  const restablecerPassword = () => {
    if (!empleado) return;
    restablecer.mutate(empleado.id, {
      onSuccess: ({ passwordTemporal }) => {
        setConfirmandoRestablecer(false);
        onCerrar();
        onPasswordTemporal({ nombre: nombreCompleto(empleado), password: passwordTemporal });
        restablecer.reset();
      },
    });
  };

  const error = guardado.error ?? restablecer.error;
  const vaALosCampos =
    error instanceof ErrorApi && (error.code === 'EMAIL_EN_USO' || error.erroresDeCampo.length > 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {esAlta ? 'Nuevo empleado' : 'Editar empleado'}
        </DialogTitle>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoTexto control={form.control} name="nombre" etiqueta="Nombre" autoComplete="off" />
            <CampoTexto control={form.control} name="apellido" etiqueta="Apellido" autoComplete="off" />
          </div>
          <CampoTexto control={form.control} name="email" etiqueta="Email" type="email" autoComplete="off" />
          <FormField
            control={form.control}
            name="rol"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Rol</FormLabel>
                <FormControl>
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={esPropio}
                    className="grid grid-cols-2 gap-3"
                  >
                    {ROLES.map(({ valor, titulo, detalle }) => (
                      <RadioGroupPrimitive.Item
                        key={valor}
                        value={valor}
                        className={cn(
                          'flex min-h-[60px] flex-col items-start justify-center rounded-control border px-4 py-2.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-55',
                          field.value === valor
                            ? 'border-brand bg-brand-soft'
                            : 'border-line-input bg-surface hover:bg-canvas',
                        )}
                      >
                        <span className="text-[15px] font-semibold text-ink">{titulo}</span>
                        <span className="text-[12.5px] text-ink-2">{detalle}</span>
                      </RadioGroupPrimitive.Item>
                    ))}
                  </RadioGroup>
                </FormControl>
                {esPropio && <p className="text-[12.5px] text-ink-2">No podés cambiar tu propio rol.</p>}
                <FormMessage />
              </FormItem>
            )}
          />
          {esAlta && (
            <p className="text-[13px] leading-relaxed text-ink-2">
              Se genera una contraseña temporal que se muestra una sola vez. El empleado puede cambiarla desde
              su menú de usuario.
            </p>
          )}
          <DialogFooter className="mt-1 items-center gap-2.5 sm:justify-between">
            {!esAlta && !esPropio ? (
              <Button type="button" variant="ghost" onClick={() => setConfirmandoRestablecer(true)}>
                <KeyRound aria-hidden="true" />
                Restablecer contraseña
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2.5">
              <Button type="button" variant="outline" onClick={onCerrar}>
                Cancelar
              </Button>
              <Button type="submit" disabled={guardado.isPending}>
                {esAlta ? 'Crear empleado' : 'Guardar cambios'}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </Form>
      {empleado && (
        <Confirmacion
          abierta={confirmandoRestablecer}
          onAbiertaChange={setConfirmandoRestablecer}
          titulo={`¿Restablecer la contraseña de ${nombreCompleto(empleado)}?`}
          descripcion="Se genera una contraseña temporal nueva: la actual deja de servir y se cierran sus sesiones abiertas."
          accion="Restablecer"
          pendiente={restablecer.isPending}
          onConfirmar={restablecerPassword}
        />
      )}
    </>
  );
}
