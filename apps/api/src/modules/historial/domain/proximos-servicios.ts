import { diferenciaEnDias, type FechaLocal, sumarMeses } from '../../../shared/time';
import { COBERTURA_MINIMA, cobertura, palabrasClave } from './texto';

// docs/requisitos/03 §3 y H-5: sólo hay sugerencia para lo que tiene un intervalo cargado; nunca se estima "a ojo".

export interface IntervaloEntrada {
  id: number;
  nombre: string;
  subsistemaId: number;
  repuestoId: number | null;
  intervaloKm: number | null;
  intervaloMeses: number | null;
}

/** Un ítem ejecutado en una OT entregada, con el km y el día en que se entregó. */
export interface ItemEjecutado {
  descripcion: string;
  subsistemaId: number;
  repuestoId: number | null;
  kmIngreso: number;
  fecha: FechaLocal;
}

export interface ProximoServicio {
  intervaloId: number;
  nombre: string;
  subsistemaId: number;
  repuestoId: number | null;
  /** `false`: el intervalo no tiene repuesto vinculado y el match fue por subsistema y texto. */
  exacto: boolean;
  nuncaRegistrado: boolean;
  ultimoKm: number | null;
  ultimaFecha: FechaLocal | null;
  proximoKm: number | null;
  proximaFecha: FechaLocal | null;
  /** Negativo cuando ya se pasó. */
  faltanKm: number | null;
  faltanDias: number | null;
  vencido: boolean;
  /** 0 a 1: cuánto del intervalo ya se consumió, por km o por tiempo, lo que esté más avanzado. */
  progreso: number | null;
}

export interface EntradaProximosServicios {
  intervalos: IntervaloEntrada[];
  items: ItemEjecutado[];
  /** `max(km_ingreso)` del vehículo (docs/03 §4). */
  kmActual: number | null;
  hoy: FechaLocal;
}

const masReciente = (a: ItemEjecutado, b: ItemEjecutado): ItemEjecutado => {
  if (a.fecha !== b.fecha) return a.fecha > b.fecha ? a : b;
  return a.kmIngreso >= b.kmIngreso ? a : b;
};

function ultimoItemQueCalza(
  intervalo: IntervaloEntrada,
  items: ItemEjecutado[],
): { item: ItemEjecutado; exacto: boolean } | null {
  let candidato: ItemEjecutado | null = null;

  if (intervalo.repuestoId !== null) {
    for (const item of items) {
      if (item.repuestoId !== intervalo.repuestoId) continue;
      candidato = candidato ? masReciente(candidato, item) : item;
    }
    return candidato && { item: candidato, exacto: true };
  }

  const requeridas = palabrasClave(intervalo.nombre);
  for (const item of items) {
    if (item.subsistemaId !== intervalo.subsistemaId) continue;
    if (cobertura(requeridas, palabrasClave(item.descripcion)) < COBERTURA_MINIMA) continue;
    candidato = candidato ? masReciente(candidato, item) : item;
  }
  return candidato && { item: candidato, exacto: false };
}

interface Calculado {
  servicio: ProximoServicio;
  /** Sin tope, para ordenar: un servicio muy pasado va antes que uno recién vencido. */
  urgencia: number;
}

function calcular(
  intervalo: IntervaloEntrada,
  items: ItemEjecutado[],
  kmActual: number | null,
  hoy: FechaLocal,
): Calculado {
  const base = {
    intervaloId: intervalo.id,
    nombre: intervalo.nombre,
    subsistemaId: intervalo.subsistemaId,
    repuestoId: intervalo.repuestoId,
  };
  const calce = ultimoItemQueCalza(intervalo, items);
  if (!calce) {
    return {
      urgencia: -1,
      servicio: {
        ...base,
        exacto: intervalo.repuestoId !== null,
        nuncaRegistrado: true,
        ultimoKm: null,
        ultimaFecha: null,
        proximoKm: null,
        proximaFecha: null,
        faltanKm: null,
        faltanDias: null,
        vencido: false,
        progreso: null,
      },
    };
  }

  const { item, exacto } = calce;
  const proximoKm = intervalo.intervaloKm === null ? null : item.kmIngreso + intervalo.intervaloKm;
  const proximaFecha =
    intervalo.intervaloMeses === null ? null : sumarMeses(item.fecha, intervalo.intervaloMeses);
  const faltanKm = proximoKm === null || kmActual === null ? null : proximoKm - kmActual;
  const faltanDias = proximaFecha === null ? null : diferenciaEnDias(hoy, proximaFecha);

  const porKm =
    intervalo.intervaloKm === null || kmActual === null
      ? null
      : (kmActual - item.kmIngreso) / intervalo.intervaloKm;
  const porTiempo =
    proximaFecha === null
      ? null
      : diferenciaEnDias(item.fecha, hoy) / Math.max(1, diferenciaEnDias(item.fecha, proximaFecha));
  const avances = [porKm, porTiempo].filter((avance): avance is number => avance !== null);
  const urgencia = avances.length === 0 ? 0 : Math.max(...avances);

  return {
    urgencia,
    servicio: {
      ...base,
      exacto,
      nuncaRegistrado: false,
      ultimoKm: item.kmIngreso,
      ultimaFecha: item.fecha,
      proximoKm,
      proximaFecha,
      faltanKm,
      faltanDias,
      // Lo que ocurra primero (docs/requisitos/03 §3, paso 4).
      vencido: (faltanKm !== null && faltanKm <= 0) || (faltanDias !== null && faltanDias <= 0),
      progreso: Math.min(1, Math.max(0, urgencia)),
    },
  };
}

/**
 * Próximos servicios de un vehículo. Vencidos primero (el más pasado antes), después los que faltan ordenados por
 * cuánto del intervalo ya se consumió, y al final los que nunca se registraron.
 */
export function calcularProximosServicios(entrada: EntradaProximosServicios): ProximoServicio[] {
  const calculados = entrada.intervalos.map((intervalo) =>
    calcular(intervalo, entrada.items, entrada.kmActual, entrada.hoy),
  );
  const grupo = ({ servicio }: Calculado) => (servicio.vencido ? 0 : servicio.nuncaRegistrado ? 2 : 1);
  return calculados
    .sort(
      (a, b) =>
        grupo(a) - grupo(b) ||
        b.urgencia - a.urgencia ||
        a.servicio.nombre.localeCompare(b.servicio.nombre, 'es'),
    )
    .map(({ servicio }) => servicio);
}
