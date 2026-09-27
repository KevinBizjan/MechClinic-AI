import type { ComponentProps } from 'react';
import type { Control, FieldValues, Path } from 'react-hook-form';
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';

type PropsInput = Omit<
  ComponentProps<typeof Input>,
  'name' | 'defaultValue' | 'value' | 'onChange' | 'onBlur'
>;

interface CampoTextoProps<T extends FieldValues> extends PropsInput {
  control: Control<T>;
  name: Path<T>;
  etiqueta: string;
}

/** Campo con etiqueta y mensaje de error debajo, conectado a React Hook Form (docs/02 §12). */
export function CampoTexto<T extends FieldValues>({ control, name, etiqueta, ...props }: CampoTextoProps<T>) {
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{etiqueta}</FormLabel>
          <FormControl>
            <Input {...props} {...field} value={field.value ?? ''} />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}
