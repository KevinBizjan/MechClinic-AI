import { normalizarPatente } from '@taller/shared';
import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface PatenteInputProps extends Omit<ComponentProps<typeof Input>, 'value' | 'onChange'> {
  value: string;
  onChange: (valor: string) => void;
}

/** Patente (design-tokens §4): normaliza mientras se escribe con la misma normalización que la API (V-1). */
export function PatenteInput({ value, onChange, className, ...props }: PatenteInputProps) {
  return (
    <Input
      {...props}
      value={value}
      onChange={(evento) => onChange(normalizarPatente(evento.target.value))}
      className={cn('font-mono uppercase tracking-[.06em]', className)}
    />
  );
}
