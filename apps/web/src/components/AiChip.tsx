import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Chip de lo que produce el asistente (design-tokens §4): píldora violeta con destellos. Siempre dice "IA". */
export function AiChip({ etiqueta = 'IA', className }: { etiqueta?: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center gap-1 rounded-full bg-ai-soft-2 px-2 text-[11px] font-bold tracking-wide text-ai-ink',
        className,
      )}
    >
      <Sparkles className="size-3" aria-hidden="true" />
      {etiqueta}
    </span>
  );
}
