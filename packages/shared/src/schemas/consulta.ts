import { z } from 'zod';
import { autorMensajeSchema, estadoConversacionSchema } from '../enums';

// Contrato del asistente de consulta (M8, docs/requisitos/04-agente-ia-casos-uso.md §4 y §5, ADR-018).

const instanteSchema = z.iso.datetime({ offset: true });
const MAX_CARACTERES_MENSAJE = 1000;

/**
 * `POST /asistente/consultas`: `vehiculoId` es opcional (se resuelve solo si el cliente tiene uno). El
 * `.default({})` admite un body vacío: a diferencia del triaje, esta ruta sí recibe un body opcional.
 */
export const iniciarConsultaSchema = z
  .object({ vehiculoId: z.number().int().positive().optional() })
  .default({});
export type IniciarConsultaInput = z.input<typeof iniciarConsultaSchema>;
export type IniciarConsulta = z.output<typeof iniciarConsultaSchema>;

/**
 * `POST /asistente/consultas/:id/mensajes`. Un texto libre llama al LLM; elegir un vehículo (botón) es
 * una decisión determinista del backend, sin llamar al modelo (mismo criterio que el triaje, docs/04 §2).
 */
export const mensajeConsultaSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('TEXTO'),
    texto: z
      .string()
      .trim()
      .min(1, 'Escribí un mensaje.')
      .max(MAX_CARACTERES_MENSAJE, `No puede superar los ${MAX_CARACTERES_MENSAJE} caracteres.`),
  }),
  z.object({ tipo: z.literal('VEHICULO'), vehiculoId: z.number().int().positive() }),
]);
export type MensajeConsultaInput = z.input<typeof mensajeConsultaSchema>;
export type MensajeConsulta = z.output<typeof mensajeConsultaSchema>;

const fuenteConsultaSchema = z.object({
  otId: z.number().int(),
  fecha: instanteSchema,
  descripcion: z.string(),
});
export type FuenteConsultaDTO = z.infer<typeof fuenteConsultaSchema>;

const sugerenciaMantenimientoSchema = z.object({
  item: z.string(),
  ultimoKm: z.number().nullable(),
  ultimaFecha: z.string().nullable(),
  proximoKm: z.number().nullable(),
  proximaFecha: z.string().nullable(),
  vencido: z.boolean(),
  // `false` si el match con el intervalo cargado fue heurístico, no por el mismo repuesto (docs/03 §3).
  exacto: z.boolean(),
});
export type SugerenciaMantenimientoDTO = z.infer<typeof sugerenciaMantenimientoSchema>;

export const REDIRIGIR_A_CONSULTA = ['TRIAJE', 'CONTACTO_TALLER'] as const;
export type RedirigirAConsulta = (typeof REDIRIGIR_A_CONSULTA)[number];
export const redirigirAConsultaSchema = z.enum(REDIRIGIR_A_CONSULTA);

/** Lo que arma el backend por turno (IA-1 a IA-5): nunca viene tal cual del LLM, siempre ensamblado acá. */
export const respuestaConsultaSchema = z.object({
  respuesta: z.string(),
  fuentes: z.array(fuenteConsultaSchema),
  sugerenciasMantenimiento: z.array(sugerenciaMantenimientoSchema),
  sinRegistro: z.boolean(),
  redirigirA: redirigirAConsultaSchema.nullable(),
});
export type RespuestaConsultaDTO = z.infer<typeof respuestaConsultaSchema>;

/** `respuesta` es `null` en los mensajes de CLIENTE y en los de SISTEMA (avisos fijos, sin estructura). */
export const mensajeConversacionConsultaSchema = z.object({
  id: z.number().int(),
  autor: autorMensajeSchema,
  contenido: z.string(),
  creadoEn: instanteSchema,
  respuesta: respuestaConsultaSchema.nullable(),
});
export type MensajeConversacionConsultaDTO = z.infer<typeof mensajeConversacionConsultaSchema>;

export const vehiculoOpcionConsultaSchema = z.object({
  id: z.number().int(),
  patente: z.string(),
  marca: z.string(),
  modelo: z.string(),
});
export type VehiculoOpcionConsultaDTO = z.infer<typeof vehiculoOpcionConsultaSchema>;

export const conversacionConsultaSchema = z.object({
  id: z.number().int(),
  estado: estadoConversacionSchema,
  mensajes: z.array(mensajeConversacionConsultaSchema),
  vehiculosDisponibles: z.array(vehiculoOpcionConsultaSchema),
  // Para armar el link de las fuentes a `/vehiculos/:id/historial`; `null` hasta que se elige el vehículo.
  vehiculoId: z.number().int().nullable(),
});
export type ConversacionConsultaDTO = z.infer<typeof conversacionConsultaSchema>;
