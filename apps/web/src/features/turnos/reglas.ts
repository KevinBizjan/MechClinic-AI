/**
 * Un cliente cancela hasta `anticipacionMinimaMin` antes del inicio, y justo en el límite todavía puede
 * (decisión #6 de docs/plan/README.md §5). Espejo de `clientePuedeCancelar` de la API, que es la que decide: esto
 * sólo evita ofrecer un botón que la API va a rechazar.
 */
export function puedeCancelarElCliente(
  inicioIso: string,
  ahora: Date,
  anticipacionMinimaMin: number,
): boolean {
  return ahora.getTime() + anticipacionMinimaMin * 60_000 <= Date.parse(inicioIso);
}

/** "1 hora" o "24 horas". */
export const describirHoras = (horas: number): string => `${horas} ${horas === 1 ? 'hora' : 'horas'}`;
