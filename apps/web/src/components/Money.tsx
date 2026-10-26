import { cn } from '@/lib/utils';

/**
 * Monto de design-tokens §4 ("Monto"): mono, `$ ` y separador de miles es-AR, a partir del string decimal que
 * manda la API (CLAUDE.md §3: nunca se opera con `number`, esto sólo formatea para mostrar).
 */
export function Money({ value, className }: { value: string; className?: string }) {
  const numero = Number(value);
  const [, centavos] = value.split('.');
  const conCentavos = centavos !== undefined && centavos !== '00';
  const texto = numero.toLocaleString('es-AR', {
    minimumFractionDigits: conCentavos ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return <span className={cn('font-mono', className)}>{`$ ${texto}`}</span>;
}
