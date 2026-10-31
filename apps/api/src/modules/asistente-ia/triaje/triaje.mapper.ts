import type { ConversacionTriajeDTO } from '@taller/shared';
import type { EstadoAsistente } from './agente-triaje.facade';

export function aConversacionTriajeDTO(estado: EstadoAsistente): ConversacionTriajeDTO {
  const { conversacion, mensajes, ficha, vehiculosDisponibles, franjas, turnoId } = estado;
  return {
    id: conversacion.id,
    estado: conversacion.estado,
    mensajes: mensajes.map((mensaje) => ({
      id: mensaje.id,
      autor: mensaje.autor,
      contenido: mensaje.contenido,
      creadoEn: mensaje.creadoEn.toISOString(),
    })),
    ficha: {
      tieneVehiculo: ficha.vehiculoId !== null || ficha.vehiculoNuevo !== null,
      vehiculoNuevo: ficha.vehiculoNuevo,
      sintomas: ficha.sintomas,
      subsistema: ficha.subsistema,
      severidad: ficha.severidad,
      confianza: ficha.confianza,
    },
    vehiculosDisponibles,
    franjas:
      franjas?.map((franja) => ({
        inicio: franja.inicio.toISOString(),
        fin: franja.fin.toISOString(),
        // Al cliente no se le muestra qué puesto le toca, sólo cuántos hay libres (docs/03 §6).
        puestosLibres: franja.puestosLibres.length,
      })) ?? null,
    turnoId,
  };
}
