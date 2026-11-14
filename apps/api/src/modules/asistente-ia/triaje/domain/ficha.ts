import type { Severidad } from '@taller/shared';
import type { SalidaTriaje, SintomaTriaje, VehiculoNuevoTriaje } from './salida-llm.schema';

/**
 * Ficha acumulada de la conversación (docs/04 §7.2), lo que se guarda en `conversaciones_ia.ficha`.
 * `vehiculoId` lo fija la UI con un botón: el LLM nunca lo ve ni puede pisarlo.
 */
export interface FichaAcumulada {
  vehiculoId: number | null;
  vehiculoNuevo: VehiculoNuevoTriaje | null;
  sintomas: SintomaTriaje[];
  subsistema: string | null;
  severidad: Severidad | null;
  confianza: number | null;
  senalesAlerta: string[];
  resumenTecnico: string | null;
  pideHumano: boolean;
}

/** `conversaciones_ia.ficha` es un `jsonb` sin forma fija en el schema: así se guarda la ficha tipada. */
export const fichaComoJson = (ficha: FichaAcumulada): Record<string, unknown> => ({ ...ficha });

export const fichaVacia = (): FichaAcumulada => ({
  vehiculoId: null,
  vehiculoNuevo: null,
  sintomas: [],
  subsistema: null,
  severidad: null,
  confianza: null,
  senalesAlerta: [],
  resumenTecnico: null,
  pideHumano: false,
});

const normalizar = (texto: string): string => texto.trim().toLowerCase();

/**
 * Un síntoma ya registrado con la misma descripción no se duplica, pero sí se completa: si el cliente recién
 * contesta "desde cuándo", ese dato llega como el mismo síntoma con `desdeCuando` y no puede perderse.
 */
function mergearSintomas(actuales: SintomaTriaje[], nuevos: SintomaTriaje[]): SintomaTriaje[] {
  const fusionados = actuales.map((actual) => {
    const repetido = nuevos.find((nuevo) => normalizar(nuevo.descripcion) === normalizar(actual.descripcion));
    return repetido
      ? {
          ...actual,
          cuandoOcurre: actual.cuandoOcurre ?? repetido.cuandoOcurre,
          desdeCuando: actual.desdeCuando ?? repetido.desdeCuando,
        }
      : actual;
  });
  const vistos = new Set(actuales.map((sintoma) => normalizar(sintoma.descripcion)));
  const agregados = nuevos.filter((sintoma) => !vistos.has(normalizar(sintoma.descripcion)));
  return [...fusionados, ...agregados];
}

function mergearVehiculoNuevo(
  actual: VehiculoNuevoTriaje | null,
  nuevo: VehiculoNuevoTriaje | null,
): VehiculoNuevoTriaje | null {
  if (!nuevo) return actual;
  return {
    patente: nuevo.patente ?? actual?.patente ?? null,
    marca: nuevo.marca ?? actual?.marca ?? null,
    modelo: nuevo.modelo ?? actual?.modelo ?? null,
    anio: nuevo.anio ?? actual?.anio ?? null,
  };
}

/**
 * Funde la salida de un turno del LLM en la ficha acumulada (docs/04 §7.2). `vehiculoId` nunca cambia acá: lo
 * fija la UI. Un campo que el LLM no mencionó en este turno (`null`) nunca borra un valor ya confirmado en un
 * turno anterior; los síntomas se acumulan sin duplicar la misma descripción.
 */
export function mergearFicha(actual: FichaAcumulada, salida: SalidaTriaje): FichaAcumulada {
  return {
    vehiculoId: actual.vehiculoId,
    // Si ya hay un vehículo existente elegido, "vehículo nuevo" no tiene sentido aunque el LLM insista.
    vehiculoNuevo: actual.vehiculoId
      ? null
      : mergearVehiculoNuevo(actual.vehiculoNuevo, salida.ficha.vehiculoNuevo),
    sintomas: mergearSintomas(actual.sintomas, salida.ficha.sintomas),
    subsistema: salida.ficha.subsistema ?? actual.subsistema,
    severidad: salida.ficha.severidad ?? actual.severidad,
    confianza: salida.ficha.confianza ?? actual.confianza,
    senalesAlerta: [...new Set([...actual.senalesAlerta, ...salida.ficha.senalesAlerta])],
    resumenTecnico: salida.resumenTecnico ?? actual.resumenTecnico,
    pideHumano: salida.pideHumano,
  };
}

const vehiculoNuevoCompleto = (vehiculo: VehiculoNuevoTriaje | null): boolean =>
  vehiculo !== null &&
  vehiculo.patente !== null &&
  vehiculo.marca !== null &&
  vehiculo.modelo !== null &&
  vehiculo.anio !== null;

export interface ResultadoCompletitud {
  completa: boolean;
  /** `subsistema` o `INDETERMINADO` si la confianza es baja, aunque el LLM haya clasificado otra cosa. */
  subsistemaEfectivo: string | null;
}

const CONFIANZA_MINIMA = 0.5;

/**
 * Completitud (docs/04 §7.5): la decide el backend, nunca el LLM. Con confianza baja, el subsistema se fuerza
 * a `INDETERMINADO` (el turno se agenda como "diagnóstico") en vez de confiar en una clasificación dudosa.
 */
export function evaluarCompletitud(ficha: FichaAcumulada): ResultadoCompletitud {
  const vehiculoIdentificado = ficha.vehiculoId !== null || vehiculoNuevoCompleto(ficha.vehiculoNuevo);
  const confianzaBaja = ficha.confianza !== null && ficha.confianza < CONFIANZA_MINIMA;
  const subsistemaEfectivo = confianzaBaja ? 'INDETERMINADO' : ficha.subsistema;
  const completa =
    vehiculoIdentificado &&
    ficha.sintomas.length >= 1 &&
    subsistemaEfectivo !== null &&
    ficha.severidad !== null &&
    ficha.resumenTecnico !== null;
  return { completa, subsistemaEfectivo };
}

/** Mensajes del cliente (incluida la elección del vehículo) a partir de los cuales se agenda aunque falte el "desde cuándo". */
export const MENSAJES_PARA_AGENDAR_SIN_DETALLE = 4;

/**
 * Cuándo ofrecer horarios (docs/04 §7.5): la ficha completa NO alcanza, porque el modelo la llena con una sola
 * frase vaga ("me chilla al frenar") y se terminaba agendando antes de repreguntar. Además hace falta el
 * "desde cuándo" de algún síntoma, salvo que sea CRÍTICA (se agenda ya: seguridad primero) o que la
 * conversación ya sea larga (para no atrapar al cliente en preguntas que no sabe contestar).
 */
export function listaParaAgendar(ficha: FichaAcumulada, mensajesDelCliente: number): boolean {
  if (!evaluarCompletitud(ficha).completa) return false;
  if (ficha.severidad === 'CRITICA') return true;
  if (ficha.sintomas.some((sintoma) => sintoma.desdeCuando !== null)) return true;
  return mensajesDelCliente >= MENSAJES_PARA_AGENDAR_SIN_DETALLE;
}
