import {
  diaIsoDeSemana,
  diasEntre,
  type FechaLocal,
  fechaLocalDe,
  type HoraLocal,
  type Rango,
  rangoLocal,
  redondearInstanteArriba,
  redondearMinutosArriba,
  sumarDias,
} from '../../../shared/time';
import { restarIntervalos } from './intervalos';

const MS_POR_MINUTO = 60_000;

export interface HorarioHabil {
  /** ISO-8601: 1 = lunes. */
  diaSemana: number;
  horaDesde: HoraLocal;
  horaHasta: HoraLocal;
}

export interface PuestoActivo {
  id: number;
  orden: number;
}

export interface BloqueoAgenda {
  /** `null`: todo el taller (feriado). */
  puestoId: number | null;
  rango: Rango;
}

/** Turno que ocupa su puesto: el llamador pasa sólo los activos (pre-reservados vigentes, confirmados e ingresados). */
export interface TurnoActivo {
  puestoId: number;
  rango: Rango;
}

export interface EntradaDisponibilidad {
  /** Primer y último día a consultar, ambos incluidos. */
  desde: FechaLocal;
  hasta: FechaLocal;
  /** Duración del servicio; se redondea hacia arriba a la granularidad. */
  duracionMin: number;
  granularidadMin: number;
  zona: string;
  anticipacionMinimaMin: number;
  horizonteDias: number;
  ahora: Date;
  horarios: HorarioHabil[];
  bloqueos: BloqueoAgenda[];
  turnos: TurnoActivo[];
  /** Sólo los puestos activos. */
  puestos: PuestoActivo[];
}

export interface FranjaDisponible {
  inicio: Date;
  fin: Date;
  /** Ids de los puestos libres en `[inicio, fin)`, en el orden de asignación (`orden`, luego `id`). */
  puestosLibres: number[];
}

/**
 * Horarios en los que se puede reservar un turno de `duracionMin` (docs/03 §6, regla S4): el turno cae completo
 * dentro de una sola franja hábil, fuera de bloqueos y de otros turnos del puesto, con la anticipación mínima
 * y dentro del horizonte. La capacidad no se guarda: sale de restar bloqueos y turnos a las franjas.
 *
 * Los inicios son marcas del reloj local (:00, :30…) y las franjas no se unen: un turno no cruza el corte del
 * mediodía aunque dos franjas queden pegadas.
 */
export function calcularFranjasDisponibles(entrada: EntradaDisponibilidad): FranjaDisponible[] {
  const { duracionMin, granularidadMin, zona } = entrada;
  if (!(duracionMin > 0)) throw new Error(`La duración del turno debe ser positiva: ${duracionMin}.`);
  if (!(granularidadMin > 0)) throw new Error(`La granularidad debe ser positiva: ${granularidadMin}.`);

  const duracionMs = redondearMinutosArriba(duracionMin, granularidadMin) * MS_POR_MINUTO;
  const pasoMs = granularidadMin * MS_POR_MINUTO;
  const masTemprano = entrada.ahora.getTime() + entrada.anticipacionMinimaMin * MS_POR_MINUTO;
  // El horizonte se cuenta en días calendario del taller, no en horas: "30 días" incluye todo el último día.
  const ultimoDia = sumarDias(fechaLocalDe(entrada.ahora, zona), entrada.horizonteDias);
  const dias = diasEntre(entrada.desde, entrada.hasta < ultimoDia ? entrada.hasta : ultimoDia);

  const franjas = dias.flatMap((fecha) =>
    entrada.horarios
      .filter((horario) => horario.diaSemana === diaIsoDeSemana(fecha))
      .map((horario) => rangoLocal(fecha, horario.horaDesde, horario.horaHasta, zona)),
  );
  const ventanasDelTaller = restarIntervalos(
    franjas,
    entrada.bloqueos.filter((bloqueo) => bloqueo.puestoId === null).map((bloqueo) => bloqueo.rango),
  );

  const porInicio = new Map<number, FranjaDisponible>();
  const puestos = [...entrada.puestos].sort((a, b) => a.orden - b.orden || a.id - b.id);

  for (const puesto of puestos) {
    const ocupado = [
      ...entrada.bloqueos.filter((bloqueo) => bloqueo.puestoId === puesto.id).map((bloqueo) => bloqueo.rango),
      ...entrada.turnos.filter((turno) => turno.puestoId === puesto.id).map((turno) => turno.rango),
    ];

    for (const ventana of restarIntervalos(ventanasDelTaller, ocupado)) {
      const primero = Math.max(ventana.inicio.getTime(), masTemprano);
      let inicio = redondearInstanteArriba(new Date(primero), granularidadMin, zona).getTime();

      for (; inicio + duracionMs <= ventana.fin.getTime(); inicio += pasoMs) {
        const franja = porInicio.get(inicio) ?? {
          inicio: new Date(inicio),
          fin: new Date(inicio + duracionMs),
          puestosLibres: [],
        };
        franja.puestosLibres.push(puesto.id);
        porInicio.set(inicio, franja);
      }
    }
  }

  return [...porInicio.values()].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
}
