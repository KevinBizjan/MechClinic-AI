import type * as React from 'react';
import { cn } from '@/lib/utils';

// Campo de design-tokens §4 y §8: 48 px, radio 12, borde line-input; con error, borde en tinta oscura (nunca
// rojo). El foco usa el contorno global de 2 px en brand (globals.css).
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-12 w-full min-w-0 rounded-control border border-line-input bg-surface px-4 text-[15px] text-ink transition-colors duration-150 selection:bg-brand selection:text-white placeholder:text-ink-3 disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:border-brand',
        'aria-invalid:border-[1.5px] aria-invalid:border-ink',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
