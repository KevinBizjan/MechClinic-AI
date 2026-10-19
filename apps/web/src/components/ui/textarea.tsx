import type * as React from 'react';
import { cn } from '@/lib/utils';

// Mismo campo que `Input` (design-tokens §4 y §8), de varias líneas.
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'min-h-24 w-full min-w-0 resize-y rounded-control border border-line-input bg-surface px-4 py-3 text-[15px] text-ink transition-colors duration-150 selection:bg-brand selection:text-white placeholder:text-ink-3 disabled:cursor-not-allowed disabled:opacity-50',
        'focus-visible:border-brand',
        'aria-invalid:border-[1.5px] aria-invalid:border-ink',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
