// La API intercambia instantes ISO-8601 con offset; la UI los muestra en la hora del taller (docs/02 §7.5).
const ZONA_TALLER = 'America/Argentina/Buenos_Aires';

const hora = new Intl.DateTimeFormat('es-AR', {
  timeZone: ZONA_TALLER,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const fecha = new Intl.DateTimeFormat('es-AR', {
  timeZone: ZONA_TALLER,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const diaCalendario = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_TALLER,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Día calendario (AAAA-MM-DD) de un instante en la zona del taller. */
const diaEnElTaller = (instante: Date) => diaCalendario.format(instante);

/** "Hoy 08:12", "Ayer 17:55" o "14/08/2026", como la columna "Último acceso" de app/usuarios.png. */
export function formatearUltimoAcceso(iso: string | null, ahora: Date = new Date()): string {
  if (!iso) return 'Nunca';
  const instante = new Date(iso);
  const dia = diaEnElTaller(instante);
  if (dia === diaEnElTaller(ahora)) return `Hoy ${hora.format(instante)}`;
  const ayer = new Date(ahora.getTime() - 86_400_000);
  if (dia === diaEnElTaller(ayer)) return `Ayer ${hora.format(instante)}`;
  return fecha.format(instante);
}

const partesDelTaller = new Intl.DateTimeFormat('en-CA', {
  timeZone: ZONA_TALLER,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const diaYHoraCorto = new Intl.DateTimeFormat('es-AR', {
  timeZone: ZONA_TALLER,
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function numerosDelTaller(instante: Date) {
  const valores = Object.fromEntries(
    partesDelTaller.formatToParts(instante).map((p) => [p.type, Number(p.value)]),
  );
  return valores as Record<'year' | 'month' | 'day' | 'hour' | 'minute' | 'second', number>;
}

const dosDigitos = (n: number) => String(n).padStart(2, '0');

/** Día (AAAA-MM-DD) y hora (HH:MM) de un instante ISO, en la hora de pared del taller. */
export function partesEnElTaller(iso: string): { dia: string; hora: string } {
  const { year, month, day, hour, minute } = numerosDelTaller(new Date(iso));
  return {
    dia: `${year}-${dosDigitos(month)}-${dosDigitos(day)}`,
    hora: `${dosDigitos(hour)}:${dosDigitos(minute)}`,
  };
}

/** Hoy (AAAA-MM-DD) en el taller. */
export const hoyEnElTaller = (ahora: Date = new Date()): string => diaEnElTaller(ahora);

/** Suma `n` días a un día calendario (AAAA-MM-DD); no depende de ninguna zona. */
export function sumarDiasAlDia(dia: string, n: number): string {
  const [anio = 0, mes = 1, d = 1] = dia.split('-').map(Number);
  return new Date(Date.UTC(anio, mes - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Instante (ISO, UTC) en el que el reloj del taller marca `dia` + `hora`. El desfase de la zona se calcula con
 * Intl, así que sirve aunque la zona tenga horario de verano: la segunda pasada corrige un cambio de hora en el medio.
 */
export function instanteDelTaller(dia: string, hora: string): string {
  const [anio = 0, mes = 1, d = 1] = dia.split('-').map(Number);
  const [hh = 0, mm = 0] = hora.split(':').map(Number);
  const supuesto = Date.UTC(anio, mes - 1, d, hh, mm);
  const desfaseDe = (instante: number) => {
    const local = numerosDelTaller(new Date(instante));
    const comoUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, local.second);
    return comoUtc - Math.floor(instante / 1000) * 1000;
  };
  const primero = supuesto - desfaseDe(supuesto);
  return new Date(supuesto - desfaseDe(primero)).toISOString();
}

/** "17/09": día y mes de un día calendario (AAAA-MM-DD). */
export function formatearDiaCorto(dia: string): string {
  const [, mes = '', d = ''] = dia.split('-');
  return `${d}/${mes}`;
}

/**
 * Tramo de un bloqueo como en app/config.png: "17/09 08:00 a 10:00" si es de una parte de un día, y
 * "12/10 todo el día" (o "12/10 al 14/10 todo el día") si cubre días enteros.
 */
export function formatearTramoDeBloqueo(inicioIso: string, finIso: string): string {
  const inicio = partesEnElTaller(inicioIso);
  const fin = partesEnElTaller(finIso);

  if (inicio.hora === '00:00' && fin.hora === '00:00') {
    const ultimo = sumarDiasAlDia(fin.dia, -1);
    return ultimo === inicio.dia
      ? `${formatearDiaCorto(inicio.dia)} todo el día`
      : `${formatearDiaCorto(inicio.dia)} al ${formatearDiaCorto(ultimo)} todo el día`;
  }
  if (inicio.dia === fin.dia) return `${formatearDiaCorto(inicio.dia)} ${inicio.hora} a ${fin.hora}`;
  return `${formatearDiaCorto(inicio.dia)} ${inicio.hora} a ${formatearDiaCorto(fin.dia)} ${fin.hora}`;
}

/** "jue 14:00": día de la semana y hora de un turno, en la hora del taller. */
export function formatearDiaYHora(iso: string): string {
  const partes = diaYHoraCorto.formatToParts(new Date(iso));
  const valor = (tipo: Intl.DateTimeFormatPartTypes) => partes.find((p) => p.type === tipo)?.value ?? '';
  return `${valor('weekday').replace('.', '')} ${valor('hour')}:${valor('minute')}`;
}

/** Día de la semana de un día calendario (AAAA-MM-DD), ISO-8601: 1 = lunes. */
export function diaDeLaSemana(dia: string): number {
  const [anio = 0, mes = 1, d = 1] = dia.split('-').map(Number);
  const jsDia = new Date(Date.UTC(anio, mes - 1, d)).getUTCDay();
  return jsDia === 0 ? 7 : jsDia;
}

const nombreDelDiaCorto = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', weekday: 'short' });

/** "jue 17": día de la semana y número de un día calendario (AAAA-MM-DD). */
export function formatearDiaDeLaSemana(dia: string): string {
  const [anio = 0, mes = 1, d = 1] = dia.split('-').map(Number);
  const nombre = nombreDelDiaCorto.format(new Date(Date.UTC(anio, mes - 1, d))).replace('.', '');
  return `${nombre} ${d}`;
}

/** "Vence en 42 min", "Vence en 3 h 10 min" o "Vence en 1 d 2 h"; "Venció" si ya pasó. */
export function formatearVencimiento(expiraEnIso: string, ahora: Date = new Date()): string {
  const minutos = Math.floor((new Date(expiraEnIso).getTime() - ahora.getTime()) / 60_000);
  if (minutos <= 0) return 'Venció';
  if (minutos < 60) return `Vence en ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `Vence en ${horas} h${minutos % 60 ? ` ${minutos % 60} min` : ''}`;
  return `Vence en ${Math.floor(horas / 24)} d${horas % 24 ? ` ${horas % 24} h` : ''}`;
}

/** ¿Es `texto` un día calendario real en formato AAAA-MM-DD? (el 2030-02-30 no lo es). */
export function esDiaCalendario(texto: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(texto) && sumarDiasAlDia(texto, 0) === texto;
}

/** "15/09/2026": la fecha de un instante en la hora del taller. */
export const formatearFecha = (iso: string): string => fecha.format(new Date(iso));

/** "Vie 18/09": día de la semana y fecha corta de un día calendario (AAAA-MM-DD). */
export function formatearDiaConFecha(dia: string): string {
  const [, mes = '', d = ''] = dia.split('-');
  const [nombre = ''] = formatearDiaDeLaSemana(dia).split(' ');
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${d.padStart(2, '0')}/${mes}`;
}

/** "2 h", "1 h 30 min" o "45 min": una duración en minutos. */
export function formatearDuracion(minutos: number): string {
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  if (horas === 0) return `${resto} min`;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** "hace 5 min", "hace 1 h", "ayer" o la fecha, como la lista de avisos (movil/m-avisos.png). */
export function formatearTiempoRelativo(iso: string, ahora: Date = new Date()): string {
  const instante = new Date(iso);
  const minutos = Math.floor((ahora.getTime() - instante.getTime()) / 60_000);
  if (minutos < 1) return 'ahora';
  if (minutos < 60) return `hace ${minutos} min`;
  if (minutos < 24 * 60 && diaEnElTaller(instante) === diaEnElTaller(ahora))
    return `hace ${Math.floor(minutos / 60)} h`;
  if (diaEnElTaller(instante) === diaEnElTaller(new Date(ahora.getTime() - 86_400_000))) return 'ayer';
  return fecha.format(instante);
}
