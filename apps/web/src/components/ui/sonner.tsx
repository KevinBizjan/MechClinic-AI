import { CircleCheckIcon, InfoIcon, Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

// Toast de design-tokens §4: fondo oscuro, éxito con icono azul y error con triángulo blanco (nunca rojo).
const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="dark"
    className="toaster group"
    icons={{
      success: <CircleCheckIcon className="size-4 text-brand-soft-2" />,
      info: <InfoIcon className="size-4" />,
      warning: <TriangleAlertIcon className="size-4" />,
      error: <TriangleAlertIcon className="size-4" />,
      loading: <Loader2Icon className="size-4 animate-spin" />,
    }}
    style={
      {
        '--normal-bg': 'var(--color-aviso)',
        '--normal-text': 'var(--color-surface)',
        '--normal-border': 'var(--color-aviso)',
        '--border-radius': 'var(--radius-control)',
      } as CSSProperties
    }
    toastOptions={{ classNames: { toast: 'shadow-toast font-sans' } }}
    {...props}
  />
);

export { Toaster };
