const MS_POR_MINUTO = 60_000;
const MS_POR_HORA = 3_600_000;

/**
 * Un CLIENTE cancela hasta `anticipacionMinimaMin` antes del inicio, y justo en el límite todavía puede
 * (decisión #6 de docs/plan/README.md §5). Pasado ese plazo, el turno sólo se anula en el taller.
 */
export function clientePuedeCancelar(inicio: Date, ahora: Date, anticipacionMinimaMin: number): boolean {
  return ahora.getTime() + anticipacionMinimaMin * MS_POR_MINUTO <= inicio.getTime();
}

/** Instante en que una pre-reservada hoy se libera sola si nadie la confirma (`horas_expiracion_prereserva`). */
export function vencimientoDePreReserva(ahora: Date, horasExpiracion: number): Date {
  return new Date(ahora.getTime() + horasExpiracion * MS_POR_HORA);
}

/** Un turno se marca ausente recién cuando llegó su hora: antes todavía puede presentarse. */
export function turnoYaComenzo(inicio: Date, ahora: Date): boolean {
  return ahora.getTime() >= inicio.getTime();
}
