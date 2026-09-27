import { TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface EstadoErrorProps {
  titulo: string;
  texto?: string;
  /** `code` del formato de error de la API (docs/02 §7.3). */
  code: string;
  /** Header `X-Request-Id` de la respuesta; falta si la request ni siquiera llegó al servidor. */
  requestId?: string | null;
  onReintentar: () => void;
}

/** Estado de error de design-tokens §4 (estados/*-error.png). En tinta oscura: los errores nunca van en rojo. */
export function EstadoError({
  titulo,
  texto = 'Hubo un problema al consultar el servidor. No se modificó ningún dato. Reintentá en unos segundos.',
  code,
  requestId,
  onReintentar,
}: EstadoErrorProps) {
  return (
    <section className="flex justify-center px-4 py-16">
      <div
        role="alert"
        className="w-full max-w-[480px] rounded-panel border border-line bg-surface p-7 shadow-elevada"
      >
        <span className="grid size-[50px] place-items-center rounded-control bg-aviso text-white">
          <TriangleAlert className="size-5" aria-hidden="true" />
        </span>
        <h2 className="mt-4 font-display text-xl font-semibold text-ink">{titulo}</h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-ink-2">{texto}</p>
        <p className="mt-3 inline-block rounded-compacto bg-surface-2 px-3 py-1.5 font-mono text-[12px] text-ink-2">
          {requestId ? `${code} · X-Request-Id: ${requestId}` : code}
        </p>
        <div className="mt-5">
          <Button onClick={onReintentar}>Reintentar</Button>
        </div>
      </div>
    </section>
  );
}
