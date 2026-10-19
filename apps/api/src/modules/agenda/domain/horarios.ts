export interface Franja {
  horaDesde: string;
  horaHasta: string;
}

/** `HH:MM:SS` (lo que devuelve la columna `time`) o `HH:MM` → `HH:MM`. */
export const normalizarHora = (hora: string): string => hora.slice(0, 5);

/**
 * Dos franjas `[desde, hasta)` se solapan si cada una empieza antes de que termine la otra; dos pegadas
 * (cierra a las 12:00 y abre a las 12:00) no (docs/03 S8).
 */
export function franjasSeSolapan(a: Franja, b: Franja): boolean {
  return (
    normalizarHora(a.horaDesde) < normalizarHora(b.horaHasta) &&
    normalizarHora(b.horaDesde) < normalizarHora(a.horaHasta)
  );
}

export function buscarFranjaSolapada<T extends Franja>(nueva: Franja, existentes: T[]): T | undefined {
  return existentes.find((existente) => franjasSeSolapan(nueva, existente));
}
