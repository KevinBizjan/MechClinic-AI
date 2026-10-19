/** Días de la semana en el orden de `horarios_habiles.dia_semana` (ISO-8601: 1 = lunes). */
export const DIAS_SEMANA = [
  { dia: 1, nombre: 'Lunes' },
  { dia: 2, nombre: 'Martes' },
  { dia: 3, nombre: 'Miércoles' },
  { dia: 4, nombre: 'Jueves' },
  { dia: 5, nombre: 'Viernes' },
  { dia: 6, nombre: 'Sábado' },
  { dia: 7, nombre: 'Domingo' },
] as const;

export const nombreDelDia = (dia: number): string => DIAS_SEMANA.find((d) => d.dia === dia)?.nombre ?? '';

/** La franja que se crea al abrir un día cerrado; después se ajusta o se suman otras. */
export const FRANJA_POR_DEFECTO = { horaDesde: '08:00', horaHasta: '12:00' } as const;
