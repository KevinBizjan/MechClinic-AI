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
