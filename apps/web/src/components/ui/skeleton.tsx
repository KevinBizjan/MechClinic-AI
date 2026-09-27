import type * as React from 'react';
import { cn } from '@/lib/utils';

// Bloque "sk" de design-tokens §4: destello de 1,4 s sobre los tonos del canvas.
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="skeleton"
      className={cn(
        'animate-destello rounded-card bg-[length:200%_100%] bg-[linear-gradient(90deg,var(--color-line-soft)_20%,var(--color-segmentado)_50%,var(--color-line-soft)_80%)]',
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
