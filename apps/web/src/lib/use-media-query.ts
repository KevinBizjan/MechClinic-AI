import { useSyncExternalStore } from 'react';

/** Por debajo de `lg` (1024 px) la app usa el marco móvil: sin menú lateral. */
export const CONSULTA_MOVIL = '(max-width: 1023px)';

export function useMediaQuery(consulta: string): boolean {
  return useSyncExternalStore(
    (avisar) => {
      const lista = window.matchMedia(consulta);
      lista.addEventListener('change', avisar);
      return () => lista.removeEventListener('change', avisar);
    },
    () => window.matchMedia(consulta).matches,
    () => false,
  );
}
