import { z } from 'zod';
import { autorMensajeSchema, estadoConversacionSchema, severidadSchema } from '../enums';
import { franjaDisponibleSchema } from './turnos';

// Contrato del asistente de triaje (M7, docs/04 §3 y §4, docs/02 §10.2).

const instanteSchema = z.iso.datetime({ offset: true });
const MAX_CARACTERES_MENSAJE = 1000;

/**
 * `POST /triaje/conversaciones/:id/mensajes`. Un texto libre llama al LLM; elegir un vehículo (botón) o
 * "Otro vehículo" son decisiones deterministas del backend, sin llamar al modelo (docs/04 §2).
 */
export const mensajeTriajeSchema = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('TEXTO'),
    texto: z
      .string()
      .trim()
      .min(1, 'Escribí un mensaje.')
      .max(MAX_CARACTERES_MENSAJE, `No puede superar los ${MAX_CARACTERES_MENSAJE} caracteres.`),
  }),
  z.object({ tipo: z.literal('VEHICULO'), vehiculoId: z.number().int().positive() }),
  z.object({ tipo: z.literal('OTRO_VEHICULO') }),
]);
export type MensajeTriajeInput = z.input<typeof mensajeTriajeSchema>;
export type MensajeTriaje = z.output<typeof mensajeTriajeSchema>;

/** `POST /triaje/conversaciones/:id/reserva`. `inicio` tiene que ser uno de los que ofreció la conversación. */
export const reservaTriajeSchema = z.object({ inicio: instanteSchema });
export type ReservaTriajeInput = z.input<typeof reservaTriajeSchema>;
export type ReservaTriaje = z.output<typeof reservaTriajeSchema>;

export const mensajeConversacionSchema = z.object({
  id: z.number().int(),
  autor: autorMensajeSchema,
  contenido: z.string(),
  creadoEn: instanteSchema,
});
export type MensajeConversacionDTO = z.infer<typeof mensajeConversacionSchema>;

const vehiculoNuevoSchema = z.object({
  patente: z.string().nullable(),
  marca: z.string().nullable(),
  modelo: z.string().nullable(),
  anio: z.number().int().nullable(),
});

const sintomaSchema = z.object({
  descripcion: z.string(),
  cuandoOcurre: z.string().nullable(),
  desdeCuando: z.string().nullable(),
});

/** Nunca lleva el `vehiculoId` interno: el cliente ya sabe cuál eligió, por su propia selección. */
export const fichaConversacionSchema = z.object({
  tieneVehiculo: z.boolean(),
  vehiculoNuevo: vehiculoNuevoSchema.nullable(),
  sintomas: z.array(sintomaSchema),
  subsistema: z.string().nullable(),
  severidad: severidadSchema.nullable(),
  confianza: z.number().nullable(),
});
export type FichaConversacionDTO = z.infer<typeof fichaConversacionSchema>;

export const vehiculoOpcionSchema = z.object({
  id: z.number().int(),
  patente: z.string(),
  marca: z.string(),
  modelo: z.string(),
});
export type VehiculoOpcionDTO = z.infer<typeof vehiculoOpcionSchema>;

/**
 * Estado completo de la conversación tras cada acción: los mensajes para pintar el chat, la ficha para los
 * chips de completitud, las opciones de vehículo mientras no se eligió ninguno y las franjas sólo cuando el
 * triaje está completo (`TRIAJE_COMPLETO`).
 */
export const conversacionTriajeSchema = z.object({
  id: z.number().int(),
  estado: estadoConversacionSchema,
  mensajes: z.array(mensajeConversacionSchema),
  ficha: fichaConversacionSchema,
  vehiculosDisponibles: z.array(vehiculoOpcionSchema),
  franjas: z.array(franjaDisponibleSchema).nullable(),
  turnoId: z.number().int().nullable(),
});
export type ConversacionTriajeDTO = z.infer<typeof conversacionTriajeSchema>;
