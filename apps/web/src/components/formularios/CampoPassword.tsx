import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';

interface CampoPasswordProps<T extends FieldValues> {
  control: Control<T>;
  name: Path<T>;
  etiqueta: string;
  autoComplete: 'current-password' | 'new-password';
}

/** Contraseña con el botón del ojo para mostrarla (acceso/login.png, movil/m-cuenta.png). */
export function CampoPassword<T extends FieldValues>({
  control,
  name,
  etiqueta,
  autoComplete,
}: CampoPasswordProps<T>) {
  const [visible, setVisible] = useState(false);
  const Icono = visible ? EyeOff : Eye;
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{etiqueta}</FormLabel>
          <div className="relative">
            <FormControl>
              <Input
                {...field}
                value={field.value ?? ''}
                type={visible ? 'text' : 'password'}
                autoComplete={autoComplete}
                className="pr-12"
              />
            </FormControl>
            <button
              type="button"
              onClick={() => setVisible((antes) => !antes)}
              aria-label={visible ? `Ocultar ${etiqueta.toLowerCase()}` : `Mostrar ${etiqueta.toLowerCase()}`}
              aria-pressed={visible}
              className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-r-control text-ink-2 hover:text-ink"
            >
              <Icono className="size-[18px]" aria-hidden="true" />
            </button>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
