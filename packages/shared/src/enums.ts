import { z } from 'zod';

// Única fuente de los enums de negocio (docs/02 §6): los usan Drizzle (pgEnum), Zod y el frontend.
// Los valores y su orden replican el DDL de docs/03 §3 ("1. Enums"); `__tests__/enums.test.ts` lo verifica
// contra el propio documento. Al agregar un valor, se actualiza docs/03 en el mismo PR y se crea una
// migración nueva (nunca se edita una ya aplicada).

// pgEnum: rol_usuario
export const ROLES_USUARIO = ['ADMIN', 'MECANICO', 'CLIENTE'] as const;
export type RolUsuario = (typeof ROLES_USUARIO)[number];
export const rolUsuarioSchema = z.enum(ROLES_USUARIO);

// pgEnum: tipo_documento
export const TIPOS_DOCUMENTO = ['DNI', 'CUIT', 'PASAPORTE'] as const;
export type TipoDocumento = (typeof TIPOS_DOCUMENTO)[number];
export const tipoDocumentoSchema = z.enum(TIPOS_DOCUMENTO);

// pgEnum: tipo_puesto
export const TIPOS_PUESTO = ['ELEVADOR', 'BOX', 'FOSA'] as const;
export type TipoPuesto = (typeof TIPOS_PUESTO)[number];
export const tipoPuestoSchema = z.enum(TIPOS_PUESTO);

// pgEnum: estado_turno
export const ESTADOS_TURNO = [
  'PRE_RESERVADO',
  'CONFIRMADO',
  'INGRESADO',
  'COMPLETADO',
  'CANCELADO',
  'AUSENTE',
  'EXPIRADO',
] as const;
export type EstadoTurno = (typeof ESTADOS_TURNO)[number];
export const estadoTurnoSchema = z.enum(ESTADOS_TURNO);

// pgEnum: origen_turno
export const ORIGENES_TURNO = ['AGENTE_IA', 'WEB_CLIENTE', 'MOSTRADOR'] as const;
export type OrigenTurno = (typeof ORIGENES_TURNO)[number];
export const origenTurnoSchema = z.enum(ORIGENES_TURNO);

// pgEnum: estado_conversacion
export const ESTADOS_CONVERSACION = [
  'ACTIVA',
  'TRIAJE_COMPLETO',
  'RESERVADA',
  'DERIVADA',
  'ABANDONADA',
] as const;
export type EstadoConversacion = (typeof ESTADOS_CONVERSACION)[number];
export const estadoConversacionSchema = z.enum(ESTADOS_CONVERSACION);

// pgEnum: autor_mensaje
export const AUTORES_MENSAJE = ['CLIENTE', 'AGENTE', 'SISTEMA'] as const;
export type AutorMensaje = (typeof AUTORES_MENSAJE)[number];
export const autorMensajeSchema = z.enum(AUTORES_MENSAJE);

// pgEnum: severidad_triaje
export const SEVERIDADES = ['BAJA', 'MEDIA', 'ALTA', 'CRITICA'] as const;
export type Severidad = (typeof SEVERIDADES)[number];
export const severidadSchema = z.enum(SEVERIDADES);

// pgEnum: estado_ot (ESPERA_REPUESTOS: ADR-016)
export const ESTADOS_OT = [
  'PENDIENTE',
  'EN_REPARACION',
  'ESPERA_REPUESTOS',
  'FINALIZADO',
  'ENTREGADO',
  'CANCELADA',
] as const;
export type EstadoOT = (typeof ESTADOS_OT)[number];
export const estadoOTSchema = z.enum(ESTADOS_OT);

// pgEnum: tipo_conversacion (docs/requisitos/04)
export const TIPOS_CONVERSACION = ['TRIAJE', 'CONSULTA'] as const;
export type TipoConversacion = (typeof TIPOS_CONVERSACION)[number];
export const tipoConversacionSchema = z.enum(TIPOS_CONVERSACION);

// pgEnum: estado_presupuesto
export const ESTADOS_PRESUPUESTO = [
  'BORRADOR',
  'EMITIDO',
  'APROBADO',
  'APROBADO_PARCIAL',
  'RECHAZADO',
  'VENCIDO',
  'ANULADO',
] as const;
export type EstadoPresupuesto = (typeof ESTADOS_PRESUPUESTO)[number];
export const estadoPresupuestoSchema = z.enum(ESTADOS_PRESUPUESTO);

// pgEnum: criticidad (semáforo; rojo, amarillo y verde son exclusivos de la criticidad, CLAUDE.md §7)
export const CRITICIDADES = ['ROJO', 'AMARILLO', 'VERDE'] as const;
export type Criticidad = (typeof CRITICIDADES)[number];
export const criticidadSchema = z.enum(CRITICIDADES);

// pgEnum: decision_renglon
export const DECISIONES_RENGLON = ['PENDIENTE', 'APROBADO', 'RECHAZADO'] as const;
export type DecisionRenglon = (typeof DECISIONES_RENGLON)[number];
export const decisionRenglonSchema = z.enum(DECISIONES_RENGLON);

// pgEnum: tipo_item
export const TIPOS_ITEM = ['REPUESTO', 'MANO_OBRA'] as const;
export type TipoItem = (typeof TIPOS_ITEM)[number];
export const tipoItemSchema = z.enum(TIPOS_ITEM);

// No es un pgEnum: es la proyección que calcula `estadoVisibleOT` (docs/requisitos/02 §2, ADR-017) al combinar
// el estado de la OT con el de su presupuesto vigente. Se toman los valores que la función devuelve; `APROBADO`
// no está porque la OT pasa a EN_REPARACION en la misma transacción que aprueba el presupuesto (OT-2).
export const ESTADOS_VISIBLES_OT = [
  'BORRADOR',
  'PRESUPUESTADO',
  'EN_REPARACION',
  'ESPERA_REPUESTOS',
  'FINALIZADO',
  'ENTREGADO',
  'CANCELADA',
  'RECHAZADO',
] as const;
export type EstadoVisibleOT = (typeof ESTADOS_VISIBLES_OT)[number];
export const estadoVisibleOTSchema = z.enum(ESTADOS_VISIBLES_OT);

// No es un pgEnum: `ot_item_adjuntos.tipo` es `text` con un CHECK (docs/03 §3, sección 9).
export const TIPOS_ADJUNTO = ['FOTO_ANTES', 'FOTO_DESPUES', 'FOTO_PIEZA', 'OTRO'] as const;
export type TipoAdjunto = (typeof TIPOS_ADJUNTO)[number];
export const tipoAdjuntoSchema = z.enum(TIPOS_ADJUNTO);

// No es un pgEnum: se calcula contra "hoy" y el km actual (docs/03 §4), nunca se guarda.
export const ESTADOS_GARANTIA = ['VIGENTE', 'VENCIDA'] as const;
export type EstadoGarantia = (typeof ESTADOS_GARANTIA)[number];
export const estadoGarantiaSchema = z.enum(ESTADOS_GARANTIA);
