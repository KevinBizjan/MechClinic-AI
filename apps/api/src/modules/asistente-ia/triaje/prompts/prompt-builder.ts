import type { MensajeHistorial } from '../../llm/llm-client';
import type { FichaAcumulada } from '../domain/ficha';
import { EJEMPLOS_FEW_SHOT, INSTRUCCION_BASE } from './triaje.v1';

export interface SubsistemaTaxonomia {
  codigo: string;
  nombre: string;
  descripcion: string;
}

/** Sólo lo técnico del vehículo: nunca nombre, documento, teléfono ni email del cliente (CLAUDE.md §6). */
export interface VehiculoConocido {
  marca: string;
  modelo: string;
  anio: number;
}

const MAX_MENSAJES_HISTORIAL = 20;

const serializarTaxonomia = (subsistemas: SubsistemaTaxonomia[]): string =>
  subsistemas.map((s) => `${s.codigo} — ${s.nombre}: ${s.descripcion}`).join('\n');

const serializarEjemplos = (): string =>
  EJEMPLOS_FEW_SHOT.map(
    (ejemplo, i) =>
      `Ejemplo ${i + 1}:\nCliente: "${ejemplo.entrada}"\nRespuesta: ${JSON.stringify(ejemplo.salida)}`,
  ).join('\n\n');

/** Lo que el LLM puede ver de la ficha: nunca `vehiculoId` (es un número interno, no aporta nada al modelo). */
const serializarFicha = (ficha: FichaAcumulada): string =>
  JSON.stringify({
    vehiculoIdentificado: ficha.vehiculoId !== null || ficha.vehiculoNuevo !== null,
    vehiculoNuevo: ficha.vehiculoNuevo,
    sintomas: ficha.sintomas,
    subsistema: ficha.subsistema,
    severidad: ficha.severidad,
    confianza: ficha.confianza,
  });

/**
 * Arma la `systemInstruction` de un turno (docs/04 §5.1): instrucción fija y versionada + taxonomía dinámica
 * (desde los subsistemas activos) + ejemplos few-shot + estado actual de la ficha + datos técnicos del
 * vehículo si ya se conoce. Nunca recibe ni puede filtrar datos personales del cliente: la firma no los admite.
 */
export function construirSystemInstruction(
  subsistemas: SubsistemaTaxonomia[],
  ficha: FichaAcumulada,
  vehiculoConocido: VehiculoConocido | null,
): string {
  const partes = [
    INSTRUCCION_BASE,
    `Subsistemas (taxonomía vigente):\n${serializarTaxonomia(subsistemas)}`,
    `Ejemplos:\n${serializarEjemplos()}`,
    `Ficha actual de la conversación: ${serializarFicha(ficha)}`,
  ];
  if (vehiculoConocido) {
    partes.push(
      `Vehículo ya identificado: ${vehiculoConocido.marca} ${vehiculoConocido.modelo} ${vehiculoConocido.anio}.`,
    );
  }
  return partes.join('\n\n');
}

/** El historial se manda completo al LLM, pero acotado a los últimos 20 mensajes (docs/04 §5.1.5). */
export function construirHistorial(mensajes: MensajeHistorial[]): MensajeHistorial[] {
  return mensajes.slice(-MAX_MENSAJES_HISTORIAL);
}
