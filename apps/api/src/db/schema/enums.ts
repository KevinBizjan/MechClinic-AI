import {
  AUTORES_MENSAJE,
  CRITICIDADES,
  DECISIONES_RENGLON,
  ESTADOS_CONVERSACION,
  ESTADOS_OT,
  ESTADOS_PRESUPUESTO,
  ESTADOS_TURNO,
  ORIGENES_TURNO,
  ROLES_USUARIO,
  SEVERIDADES,
  TIPOS_CONVERSACION,
  TIPOS_DOCUMENTO,
  TIPOS_ITEM,
  TIPOS_PUESTO,
} from '@taller/shared';
import { pgEnum } from 'drizzle-orm/pg-core';

// Mismo orden que docs/03 §3 "1. Enums". Los valores salen de packages/shared (única fuente).
export const rolUsuario = pgEnum('rol_usuario', ROLES_USUARIO);
export const tipoDocumento = pgEnum('tipo_documento', TIPOS_DOCUMENTO);
export const tipoPuesto = pgEnum('tipo_puesto', TIPOS_PUESTO);
export const estadoTurno = pgEnum('estado_turno', ESTADOS_TURNO);
export const origenTurno = pgEnum('origen_turno', ORIGENES_TURNO);
export const estadoConversacion = pgEnum('estado_conversacion', ESTADOS_CONVERSACION);
export const autorMensaje = pgEnum('autor_mensaje', AUTORES_MENSAJE);
export const severidadTriaje = pgEnum('severidad_triaje', SEVERIDADES);
export const estadoOt = pgEnum('estado_ot', ESTADOS_OT);
export const tipoConversacion = pgEnum('tipo_conversacion', TIPOS_CONVERSACION);
export const estadoPresupuesto = pgEnum('estado_presupuesto', ESTADOS_PRESUPUESTO);
export const criticidad = pgEnum('criticidad', CRITICIDADES);
export const decisionRenglon = pgEnum('decision_renglon', DECISIONES_RENGLON);
export const tipoItem = pgEnum('tipo_item', TIPOS_ITEM);
