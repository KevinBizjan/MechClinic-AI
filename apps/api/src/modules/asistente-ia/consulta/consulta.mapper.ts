import {
  type ConversacionConsultaDTO,
  type RespuestaConsultaDTO,
  respuestaConsultaSchema,
} from '@taller/shared';
import type { EstadoAsistenteConsulta } from './agente-consulta.facade';

/** `salida_llm` es el objeto ya ensamblado por la Facade (`guardarRespuesta`), nunca la salida cruda del LLM. */
function respuestaDe(salidaLlm: unknown): RespuestaConsultaDTO | null {
  const parseado = respuestaConsultaSchema.safeParse(salidaLlm);
  return parseado.success ? parseado.data : null;
}

export function aConversacionConsultaDTO(estado: EstadoAsistenteConsulta): ConversacionConsultaDTO {
  const { conversacion, mensajes, vehiculosDisponibles, vehiculoId } = estado;
  return {
    id: conversacion.id,
    estado: conversacion.estado,
    mensajes: mensajes.map((mensaje) => ({
      id: mensaje.id,
      autor: mensaje.autor,
      contenido: mensaje.contenido,
      creadoEn: mensaje.creadoEn.toISOString(),
      respuesta: mensaje.autor === 'AGENTE' ? respuestaDe(mensaje.salidaLlm) : null,
    })),
    vehiculosDisponibles,
    vehiculoId,
  };
}
