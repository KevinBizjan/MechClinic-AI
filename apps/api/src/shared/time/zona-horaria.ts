import { TZDate } from '@date-fns/tz';
import { addMonths, differenceInCalendarDays, getISODay } from 'date-fns';
import type { Rango } from './rango';

// Todo helper recibe la zona (`configuracion_taller.zona_horaria`) y el reloj como argumentos: ninguno lee
// `new Date()` ni la zona del servidor, así la lógica de agenda es determinista (docs/02 §7.5).

/** Fecha calendario local, `YYYY-MM-DD` (lo que devuelve una columna `date`). */
export type FechaLocal = string;
/** Hora de pared local, `HH:MM` o `HH:MM:SS` (lo que devuelve una columna `time`); `24:00` es el fin del día. */
export type HoraLocal = string;

const MS_POR_MINUTO = 60_000;
const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const HORA = /^(?:([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?|(24):00(?::00)?)$/;

interface PartesFecha {
  anio: number;
  mes: number;
  dia: number;
}

function partesDe(fecha: FechaLocal): PartesFecha {
  const [, anio, mes, dia] = FECHA.exec(fecha) ?? [];
  const partes = { anio: Number(anio), mes: Number(mes), dia: Number(dia) };
  // 2026-02-30 pasa el formato pero no existe: se comprueba con el calendario, que lo desborda a marzo.
  const control = new TZDate(partes.anio, partes.mes - 1, partes.dia, 'UTC');
  if (!anio || control.getMonth() !== partes.mes - 1 || control.getDate() !== partes.dia) {
    throw new Error(`Fecha local inválida: ${fecha}`);
  }
  return partes;
}

function segundosDe(hora: HoraLocal): number {
  const [, hh, mm, ss, finDelDia] = HORA.exec(hora) ?? [];
  if (finDelDia) return 24 * 3600;
  if (hh === undefined || mm === undefined) throw new Error(`Hora local inválida: ${hora}`);
  return Number(hh) * 3600 + Number(mm) * 60 + Number(ss ?? 0);
}

/** Suma `n` días (negativos restan) a una fecha calendario; no depende de ninguna zona. */
export function sumarDias(fecha: FechaLocal, n: number): FechaLocal {
  const { anio, mes, dia } = partesDe(fecha);
  return formatearFecha(new TZDate(anio, mes - 1, dia + n, 'UTC'));
}

/** Suma `n` meses a una fecha calendario; si el día no existe en el mes de llegada, queda en su último día. */
export function sumarMeses(fecha: FechaLocal, n: number): FechaLocal {
  const { anio, mes, dia } = partesDe(fecha);
  return formatearFecha(addMonths(new TZDate(anio, mes - 1, dia, 'UTC'), n));
}

/** Días calendario de `desde` a `hasta` (negativo si `hasta` es anterior). */
export function diferenciaEnDias(desde: FechaLocal, hasta: FechaLocal): number {
  const a = partesDe(desde);
  const b = partesDe(hasta);
  return differenceInCalendarDays(
    new TZDate(b.anio, b.mes - 1, b.dia, 'UTC'),
    new TZDate(a.anio, a.mes - 1, a.dia, 'UTC'),
  );
}

function formatearFecha(fecha: Date): FechaLocal {
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${String(fecha.getFullYear()).padStart(4, '0')}-${mm}-${dd}`;
}

/** Instante UTC en el que, en `zona`, el reloj de pared marca `fecha` + `hora`. */
export function instanteLocal(fecha: FechaLocal, hora: HoraLocal, zona: string): Date {
  const { anio, mes, dia } = partesDe(fecha);
  const segundos = segundosDe(hora);
  // `24:00` desborda al día siguiente, igual que Date: es el cierre exclusivo de una franja que llega a medianoche.
  const local = new TZDate(anio, mes - 1, dia, 0, 0, segundos, 0, zona);
  return new Date(local.getTime());
}

/** Franja hábil de un día (`horarios_habiles`) como intervalo UTC `[desde, hasta)`. */
export function rangoLocal(
  fecha: FechaLocal,
  horaDesde: HoraLocal,
  horaHasta: HoraLocal,
  zona: string,
): Rango {
  return { inicio: instanteLocal(fecha, horaDesde, zona), fin: instanteLocal(fecha, horaHasta, zona) };
}

/** Primer instante del día local. */
export function inicioDelDia(fecha: FechaLocal, zona: string): Date {
  return instanteLocal(fecha, '00:00', zona);
}

/** Fin del día local, exclusivo: la medianoche siguiente, así el día es el intervalo `[inicio, fin)`. */
export function finDelDia(fecha: FechaLocal, zona: string): Date {
  return inicioDelDia(sumarDias(fecha, 1), zona);
}

/** Fecha local en `zona` a la que pertenece un instante. */
export function fechaLocalDe(instante: Date, zona: string): FechaLocal {
  return formatearFecha(new TZDate(instante.getTime(), zona));
}

/** Día ISO-8601 de la semana de una fecha calendario: 1 = lunes … 7 = domingo (`horarios_habiles.dia_semana`). */
export function diaIsoDeSemana(fecha: FechaLocal): number {
  const { anio, mes, dia } = partesDe(fecha);
  return getISODay(new TZDate(anio, mes - 1, dia, 'UTC'));
}

/** Los días de `desde` a `hasta`, ambos incluidos. */
export function diasEntre(desde: FechaLocal, hasta: FechaLocal): FechaLocal[] {
  const dias: FechaLocal[] = [];
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) dias.push(dia);
  return dias;
}

/** Múltiplo de `granularidadMin` más chico que alcanza `minutos` (la duración de un turno ocupa bloques enteros). */
export function redondearMinutosArriba(minutos: number, granularidadMin: number): number {
  return Math.ceil(minutos / granularidadMin) * granularidadMin;
}

/**
 * Primer instante ≥ `instante` que cae en la grilla de `granularidadMin` del reloj de pared de `zona`
 * (p. ej. 09:10 con 30 min → 09:30). Un instante ya alineado se devuelve igual.
 */
export function redondearInstanteArriba(instante: Date, granularidadMin: number, zona: string): Date {
  const local = new TZDate(instante.getTime(), zona);
  const milisegundosDelDia =
    ((local.getHours() * 60 + local.getMinutes()) * 60 + local.getSeconds()) * 1000 + local.getMilliseconds();
  const paso = granularidadMin * MS_POR_MINUTO;
  const redondeado = Math.ceil(milisegundosDelDia / paso) * paso;
  const medianoche = new TZDate(local.getFullYear(), local.getMonth(), local.getDate(), zona);
  // Se suma sobre el reloj de pared (no sobre el instante) para que un cambio de hora no desalinee la grilla.
  const minutosDelDia = redondeado / MS_POR_MINUTO;
  medianoche.setHours(Math.floor(minutosDelDia / 60), minutosDelDia % 60, 0, 0);
  return new Date(medianoche.getTime());
}
