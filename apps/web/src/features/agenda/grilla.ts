import type { BloqueoDTO, EstadoTurno, HorarioHabilDTO, PuestoDTO, TurnoDTO } from '@taller/shared';
import { diaDeLaSemana, hoyEnElTaller, partesEnElTaller, sumarDiasAlDia } from '@/lib/fechas';

// Cálculo puro de la grilla del día (M4-P7): la pantalla sólo dibuja lo que sale de acá. Todo se mide en minutos
// desde la medianoche, en la hora de pared del taller.

export interface Tramo {
  desdeMin: number;
  hastaMin: number;
}

const MIN_POR_HORA = 60;
const MIN_POR_DIA = 24 * MIN_POR_HORA;
// Un día sin horario ni turnos se dibuja igual: con el horario típico de un taller.
const ESCALA_POR_DEFECTO: Tramo = { desdeMin: 8 * MIN_POR_HORA, hastaMin: 18 * MIN_POR_HORA };

/** Los que ocupan su puesto (espejo de `ex_turno_sin_superposicion`, docs/03 §3). */
export const ESTADOS_QUE_OCUPAN = [
  'PRE_RESERVADO',
  'CONFIRMADO',
  'INGRESADO',
] as const satisfies readonly EstadoTurno[];

/** Los que dibuja la grilla (la leyenda de app/agenda.png): un cancelado o un ausente ya no se muestra. */
const ESTADOS_EN_LA_GRILLA: readonly EstadoTurno[] = [...ESTADOS_QUE_OCUPAN, 'COMPLETADO', 'EXPIRADO'];
const ESTADOS_DEL_CONSUMO: readonly EstadoTurno[] = [...ESTADOS_QUE_OCUPAN, 'COMPLETADO'];

export const ocupaPuesto = (estado: EstadoTurno): boolean => ESTADOS_QUE_OCUPAN.some((e) => e === estado);

export function minutosDeHora(hora: string): number {
  const [horas = 0, minutos = 0] = hora.split(':').map(Number);
  return horas * MIN_POR_HORA + minutos;
}

export function horaDeMinutos(minutos: number): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${dos(Math.floor(minutos / MIN_POR_HORA))}:${dos(minutos % MIN_POR_HORA)}`;
}

/** Minuto (0 a 1440) en que cae un instante dentro de `dia`; lo que cae fuera del día se recorta a sus bordes. */
export function minutoDelDia(iso: string, dia: string): number {
  const { dia: diaDelInstante, hora } = partesEnElTaller(iso);
  if (diaDelInstante < dia) return 0;
  if (diaDelInstante > dia) return MIN_POR_DIA;
  return minutosDeHora(hora);
}

export const tramoDeInstantes = (inicio: string, fin: string, dia: string): Tramo => ({
  desdeMin: minutoDelDia(inicio, dia),
  hastaMin: minutoDelDia(fin, dia),
});

const hayTramo = ({ desdeMin, hastaMin }: Tramo) => hastaMin > desdeMin;
export const minutosDe = (tramos: Tramo[]): number =>
  tramos.reduce((suma, t) => suma + (hayTramo(t) ? t.hastaMin - t.desdeMin : 0), 0);

/** Ordena y fusiona los tramos que se tocan o se pisan; descarta los vacíos. */
export function unirTramos(tramos: Tramo[]): Tramo[] {
  const unidos: Tramo[] = [];
  for (const tramo of tramos.filter(hayTramo).sort((a, b) => a.desdeMin - b.desdeMin)) {
    const ultimo = unidos.at(-1);
    if (ultimo && tramo.desdeMin <= ultimo.hastaMin)
      ultimo.hastaMin = Math.max(ultimo.hastaMin, tramo.hastaMin);
    else unidos.push({ ...tramo });
  }
  return unidos;
}

/** Lo que queda de `base` al sacarle `quitar`. */
export function restarTramos(base: Tramo[], quitar: Tramo[]): Tramo[] {
  const aQuitar = unirTramos(quitar);
  return unirTramos(base).flatMap((tramo) => {
    const restos: Tramo[] = [];
    let desde = tramo.desdeMin;
    for (const corte of aQuitar) {
      if (corte.hastaMin <= desde || corte.desdeMin >= tramo.hastaMin) continue;
      if (corte.desdeMin > desde) restos.push({ desdeMin: desde, hastaMin: corte.desdeMin });
      desde = Math.max(desde, corte.hastaMin);
    }
    if (desde < tramo.hastaMin) restos.push({ desdeMin: desde, hastaMin: tramo.hastaMin });
    return restos;
  });
}

const seSuperponen = (a: Tramo, b: Tramo) => a.desdeMin < b.hastaMin && b.desdeMin < a.hastaMin;

/** Las franjas hábiles del día de la semana de `dia`, unidas. */
export function tramosHabiles(horarios: HorarioHabilDTO[], dia: string): Tramo[] {
  const diaSemana = diaDeLaSemana(dia);
  return unirTramos(
    horarios
      .filter((franja) => franja.diaSemana === diaSemana)
      .map((franja) => ({
        desdeMin: minutosDeHora(franja.horaDesde),
        hastaMin: minutosDeHora(franja.horaHasta),
      })),
  );
}

// --- Escala ---

export interface EscalaGrilla {
  inicioMin: number;
  finMin: number;
  pasoMin: number;
  /** Cantidad de columnas de tiempo: una por cada `pasoMin` entre `inicioMin` y `finMin`. */
  columnas: number;
  /** Una marca por hora, con la columna (desde 0) donde empieza. */
  horas: { hora: string; columna: number }[];
}

/** Cubre todos los tramos, redondeando a horas enteras para que cada marca caiga en el borde de una columna. */
export function crearEscala(tramos: Tramo[], pasoMin: number): EscalaGrilla {
  const validos = tramos.filter(hayTramo);
  const desde = validos.length ? Math.min(...validos.map((t) => t.desdeMin)) : ESCALA_POR_DEFECTO.desdeMin;
  const hasta = validos.length ? Math.max(...validos.map((t) => t.hastaMin)) : ESCALA_POR_DEFECTO.hastaMin;
  const inicioMin = Math.floor(desde / MIN_POR_HORA) * MIN_POR_HORA;
  const finMin = Math.ceil(hasta / MIN_POR_HORA) * MIN_POR_HORA;

  const horas: EscalaGrilla['horas'] = [];
  for (let minuto = inicioMin; minuto < finMin; minuto += MIN_POR_HORA) {
    horas.push({ hora: horaDeMinutos(minuto), columna: (minuto - inicioMin) / pasoMin });
  }
  return { inicioMin, finMin, pasoMin, columnas: (finMin - inicioMin) / pasoMin, horas };
}

/** Columnas (desde 0, fin excluido) que cubre un tramo; `null` si cae fuera de la escala. Un turno siempre ocupa al menos una. */
export function columnasDe(escala: EscalaGrilla, tramo: Tramo): { desde: number; hasta: number } | null {
  const desde = Math.max(tramo.desdeMin, escala.inicioMin);
  const hasta = Math.min(tramo.hastaMin, escala.finMin);
  if (hasta <= desde) return null;
  const primera = Math.floor((desde - escala.inicioMin) / escala.pasoMin);
  const ultima = Math.ceil((hasta - escala.inicioMin) / escala.pasoMin);
  return { desde: primera, hasta: Math.max(ultima, primera + 1) };
}

/** Lo que está dentro de la escala pero fuera del horario hábil: se raya en la grilla. */
export function tramosNoHabiles(escala: EscalaGrilla, habiles: Tramo[]): Tramo[] {
  return restarTramos([{ desdeMin: escala.inicioMin, hastaMin: escala.finMin }], habiles);
}

/** "12:00 a 14:00", o "12:00 a 14:00 y 17:00 a 18:00" si hay más de un corte. */
export const describirTramos = (tramos: Tramo[]): string =>
  tramos.map((t) => `${horaDeMinutos(t.desdeMin)} a ${horaDeMinutos(t.hastaMin)}`).join(' y ');

// --- Filas ---

export interface BloqueDeBloqueo {
  bloqueo: BloqueoDTO;
  tramo: Tramo;
}

export interface FilaPuesto {
  puesto: PuestoDTO;
  turnos: TurnoDTO[];
  bloqueos: BloqueDeBloqueo[];
}

/**
 * Una fila por puesto activo (y por uno inactivo que tuvo turnos ese día), con sus turnos visibles ordenados y los
 * bloqueos que le tocan, propios o de todo el taller. Un turno expirado que pisa a otro no se dibuja: ya no ocupa.
 */
export function armarFilas(
  puestos: PuestoDTO[],
  turnos: TurnoDTO[],
  bloqueos: BloqueoDTO[],
  dia: string,
): FilaPuesto[] {
  const tramoDeTurno = (turno: TurnoDTO) => tramoDeInstantes(turno.inicio, turno.fin, dia);
  const visibles = turnos.filter((turno) => ESTADOS_EN_LA_GRILLA.includes(turno.estado));

  const filas = puestos
    .map((puesto): FilaPuesto => {
      const delPuesto = visibles
        .filter((turno) => turno.puesto.id === puesto.id)
        .sort((a, b) => a.inicio.localeCompare(b.inicio));
      const vigentes = delPuesto.filter((turno) => turno.estado !== 'EXPIRADO');
      return {
        puesto,
        turnos: delPuesto.filter(
          (turno) =>
            turno.estado !== 'EXPIRADO' ||
            !vigentes.some((otro) => seSuperponen(tramoDeTurno(turno), tramoDeTurno(otro))),
        ),
        bloqueos: bloqueos
          .filter((bloqueo) => bloqueo.puestoId === null || bloqueo.puestoId === puesto.id)
          .map((bloqueo) => ({ bloqueo, tramo: tramoDeInstantes(bloqueo.inicio, bloqueo.fin, dia) }))
          .filter(({ tramo }) => hayTramo(tramo)),
      };
    })
    .filter(({ puesto, turnos: suyos }) => puesto.activo || suyos.length > 0);

  return filas.sort((a, b) => a.puesto.orden - b.puesto.orden || a.puesto.id - b.puesto.id);
}

/** Primer minuto de `dia` en que todavía se puede reservar: nunca antes de "ahora". */
export function primerMinutoReservable(dia: string, ahora: Date): number {
  const hoy = hoyEnElTaller(ahora);
  if (dia < hoy) return Number.POSITIVE_INFINITY;
  if (dia > hoy) return 0;
  return minutoDelDia(ahora.toISOString(), dia);
}

/**
 * Columnas (desde 0) donde empieza un hueco libre del puesto: dentro del horario hábil, sin turno ni bloqueo
 * encima y que no arranque en el pasado. Son los lugares donde un clic abre el alta de un turno.
 */
export function columnasLibres(
  escala: EscalaGrilla,
  fila: FilaPuesto,
  habiles: Tramo[],
  primerMinuto: number,
  dia: string,
): number[] {
  const ocupados = [
    ...fila.turnos
      .filter((turno) => ocupaPuesto(turno.estado))
      .map((turno) => tramoDeInstantes(turno.inicio, turno.fin, dia)),
    ...fila.bloqueos.map(({ tramo }) => tramo),
  ];
  const libres: number[] = [];
  for (let columna = 0; columna < escala.columnas; columna++) {
    const desdeMin = escala.inicioMin + columna * escala.pasoMin;
    const celda = { desdeMin, hastaMin: desdeMin + escala.pasoMin };
    const dentroDelHorario = habiles.some(
      (h) => h.desdeMin <= celda.desdeMin && celda.hastaMin <= h.hastaMin,
    );
    if (dentroDelHorario && desdeMin >= primerMinuto && !ocupados.some((o) => seSuperponen(o, celda))) {
      libres.push(columna);
    }
  }
  return libres;
}

// --- Capacidad ---

export interface CapacidadDelDia {
  /** Horas hábiles de los puestos activos, sin los bloqueos. */
  totalMin: number;
  usadoMin: number;
}

/** "Capacidad usada del día" (app/agenda.png): lo reservado sobre lo que el taller puede atender (docs/03 §6). */
export function capacidadDelDia(filas: FilaPuesto[], habiles: Tramo[], dia: string): CapacidadDelDia {
  const activas = filas.filter(({ puesto }) => puesto.activo);
  const totalMin = activas.reduce(
    (suma, fila) =>
      suma +
      minutosDe(
        restarTramos(
          habiles,
          fila.bloqueos.map(({ tramo }) => tramo),
        ),
      ),
    0,
  );
  const usadoMin = filas.reduce(
    (suma, fila) =>
      suma +
      minutosDe(
        fila.turnos
          .filter((turno) => ESTADOS_DEL_CONSUMO.includes(turno.estado))
          .map((turno) => tramoDeInstantes(turno.inicio, turno.fin, dia)),
      ),
    0,
  );
  return { totalMin, usadoMin };
}

/** "14,5" o "40": horas con a lo sumo un decimal. */
export const formatearHoras = (minutos: number): string =>
  (minutos / MIN_POR_HORA).toLocaleString('es-AR', { maximumFractionDigits: 1 });

// --- Lista por puesto (móvil) ---

export type RenglonDeLista =
  | { tipo: 'turno'; turno: TurnoDTO; tramo: Tramo }
  | { tipo: 'bloqueo'; bloqueo: BloqueoDTO; tramo: Tramo }
  | { tipo: 'libre'; tramo: Tramo };

/**
 * Los turnos y bloqueos del puesto en orden, con un renglón "libre" en cada hueco entre dos de ellos que cae dentro
 * del horario hábil (movil/m-agenda.png). Lo libre antes del primero o después del último no se lista.
 */
export function renglonesDeLaFila(fila: FilaPuesto, habiles: Tramo[], dia: string): RenglonDeLista[] {
  const items: RenglonDeLista[] = [
    ...fila.turnos.map(
      (turno): RenglonDeLista => ({
        tipo: 'turno',
        turno,
        tramo: tramoDeInstantes(turno.inicio, turno.fin, dia),
      }),
    ),
    ...fila.bloqueos.map(({ bloqueo, tramo }): RenglonDeLista => ({ tipo: 'bloqueo', bloqueo, tramo })),
  ].sort((a, b) => a.tramo.desdeMin - b.tramo.desdeMin || a.tramo.hastaMin - b.tramo.hastaMin);

  const renglones: RenglonDeLista[] = [];
  let hasta = Number.NEGATIVE_INFINITY;
  for (const item of items) {
    if (Number.isFinite(hasta) && item.tramo.desdeMin > hasta) {
      const huecos = restarTramos(habiles, [
        { desdeMin: 0, hastaMin: hasta },
        { desdeMin: item.tramo.desdeMin, hastaMin: MIN_POR_DIA },
      ]);
      for (const hueco of huecos) renglones.push({ tipo: 'libre', tramo: hueco });
    }
    renglones.push(item);
    hasta = Math.max(hasta, item.tramo.hastaMin);
  }
  return renglones;
}

// --- Navegación por día ---

/**
 * `hoy` y los próximos días con horario hábil, `cantidad` en total: los atajos de app/agenda.png ("Hoy · jue 17",
 * "Vie 18", "Lun 21", sin el fin de semana). Si el taller no cargó ningún horario, son días corridos.
 */
export function diasParaElegir(hoy: string, horarios: HorarioHabilDTO[], cantidad = 3): string[] {
  const abiertos = new Set(horarios.map((franja) => franja.diaSemana));
  const dias = [hoy];
  for (let desfase = 1; desfase <= 14 && dias.length < cantidad; desfase++) {
    const dia = sumarDiasAlDia(hoy, desfase);
    if (abiertos.size === 0 || abiertos.has(diaDeLaSemana(dia))) dias.push(dia);
  }
  return dias;
}
