import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoPassword } from '@/components/formularios/CampoPassword';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useCambiarPassword } from '../api';
import { type CambiarPasswordForm, cambiarPasswordFormSchema } from '../esquemas';

function Requisito({ cumplido, children }: { cumplido: boolean; children: string }) {
  return (
    <li className={cn('flex items-center gap-2.5 text-[13.5px]', cumplido ? 'text-ink' : 'text-ink-2')}>
      <span
        className={cn(
          'grid size-[18px] place-items-center rounded-[5px] border',
          cumplido ? 'border-brand bg-brand text-white' : 'border-line-input bg-surface',
        )}
        aria-hidden="true"
      >
        {cumplido && <Check className="size-3" strokeWidth={3} />}
      </span>
      {children}
      <span className="sr-only">{cumplido ? '(cumplido)' : '(pendiente)'}</span>
    </li>
  );
}

/**
 * Cambio de contraseña con validación en vivo (movil/m-cuenta-validacion.png). Lo usan el diálogo del menú de
 * usuario y la pantalla "Mi cuenta" del cliente (M3-P6).
 */
export function FormularioCambiarPassword({ onGuardado }: { onGuardado?: () => void }) {
  const cambiar = useCambiarPassword();
  const form = useForm<CambiarPasswordForm>({
    resolver: zodResolver(cambiarPasswordFormSchema),
    mode: 'onTouched',
    defaultValues: { passwordActual: '', passwordNueva: '', repetirPassword: '' },
  });
  const [actual, nueva, repetir] = useWatch({
    control: form.control,
    name: ['passwordActual', 'passwordNueva', 'repetirPassword'],
  });

  const guardar = form.handleSubmit(({ repetirPassword: _, ...datos }) => {
    cambiar.mutate(datos, {
      onSuccess: () => {
        form.reset();
        toast.success('Contraseña actualizada.');
        onGuardado?.();
      },
      // La contraseña actual incorrecta llega como error del campo (400 PASSWORD_ACTUAL_INCORRECTA).
      onError: (error) => aplicarErroresDeCampo(form, error),
    });
  });

  const error = cambiar.error;
  const vaALosCampos = error instanceof ErrorApi && error.erroresDeCampo.length > 0;

  return (
    <Form {...form}>
      <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
        {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
        <CampoPassword
          control={form.control}
          name="passwordActual"
          etiqueta="Contraseña actual"
          autoComplete="current-password"
        />
        <CampoPassword
          control={form.control}
          name="passwordNueva"
          etiqueta="Contraseña nueva"
          autoComplete="new-password"
        />
        <CampoPassword
          control={form.control}
          name="repetirPassword"
          etiqueta="Repetí la contraseña nueva"
          autoComplete="new-password"
        />
        <ul aria-label="Requisitos de la contraseña nueva" className="flex flex-col gap-1.5">
          <Requisito cumplido={nueva.length >= 8}>8 caracteres o más</Requisito>
          <Requisito cumplido={nueva !== '' && nueva !== actual}>Distinta de la actual</Requisito>
          <Requisito cumplido={repetir !== '' && repetir === nueva}>Coincide con la confirmación</Requisito>
        </ul>
        <Button type="submit" size="lg" className="w-full" disabled={cambiar.isPending}>
          {cambiar.isPending ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </Form>
  );
}
