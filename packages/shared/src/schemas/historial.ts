import { z } from 'zod';
import { estadoGarantiaSchema, estadoOTSchema, tipoAdjuntoSchema, tipoItemSchema } from '../enums';

// Contrato del historial clínico (M6, docs/requisitos/03): ítems de OT, fotos, notas de corrección,
// cronología por vehículo y próximos servicios.

const instanteSchema = z.iso.datetime({ offset: true });
const fechaSchema = z.iso.date();

/** Cuerpo de texto de las notas y observaciones: sin espacios alrededor y con tope razonable. */
const textoLibre = (max: number) =>
  z.string().trim().min(1, 'Este campo es obligatorio.').max(max, `No puede superar los ${max} caracteres.`);

/** `:id` de la OT e `:itemId` de uno de sus ítems. */
export const otItemParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  itemId: z.coerce.number().int().positive(),
});

// --- Observaciones del ítem (H-2) ---

/** `PATCH /ordenes-trabajo/:id/items/:itemId`: la observación del mecánico, sólo con la OT abierta. */
export const itemObservacionesSchema = z.object({ descripcion: textoLibre(500) });
export type ItemObservaciones = z.output<typeof itemObservacionesSchema>;

// --- Adjuntos (H-2, H-6) ---

/** Campos de texto del `multipart/form-data` de `POST .../adjuntos`; el archivo viaja en el campo `archivo`. */
export const adjuntoAltaSchema = z.object({
  tipo: tipoAdjuntoSchema,
  descripcion: z
    .string()
    .trim()
    .max(300, 'No puede superar los 300 caracteres.')
    .optional()
    .transform((valor) => (valor ? valor : undefined)),
});
export type AdjuntoAlta = z.output<typeof adjuntoAltaSchema>;

export const adjuntoSchema = z.object({
  id: z.number().int(),
  otItemId: z.number().int(),
  tipo: tipoAdjuntoSchema,
  contentType: z.string(),
  tamanioBytes: z.number().int(),
  descripcion: z.string().nullable(),
  /** URL firmada de lectura (docs/requisitos/03 H-2): deja de funcionar pasados los 5 minutos. */
  url: z.string(),
  urlVenceEn: instanteSchema,
  creadoEn: instanteSchema,
});
export type AdjuntoDTO = z.infer<typeof adjuntoSchema>;

// --- Notas de corrección (H-3) ---

/** `POST /ordenes-trabajo/:id/items/:itemId/notas-correccion` (ADMIN, sólo OT ENTREGADA). */
export const notaCorreccionAltaSchema = z.object({ texto: textoLibre(2000) });
export type NotaCorreccionAlta = z.output<typeof notaCorreccionAltaSchema>;

export const notaCorreccionSchema = z.object({
  id: z.number().int(),
  otItemId: z.number().int(),
  texto: z.string(),
  creadoEn: instanteSchema,
});
export type NotaCorreccionDTO = z.infer<typeof notaCorreccionSchema>;

// --- Ítems de una OT (pantalla de fotos del taller) ---

export const subsistemaResumenSchema = z.object({
  id: z.number().int(),
  codigo: z.string(),
  nombre: z.string(),
});
export type SubsistemaResumenDTO = z.infer<typeof subsistemaResumenSchema>;

export const otItemSchema = z.object({
  id: z.number().int(),
  otId: z.number().int(),
  subsistema: subsistemaResumenSchema,
  tipo: tipoItemSchema,
  descripcion: z.string(),
  cantidad: z.string(),
  garantiaMeses: z.number().int().nullable(),
  garantiaKm: z.number().int().nullable(),
  adjuntosCount: z.number().int(),
});
export type OtItemDTO = z.infer<typeof otItemSchema>;

/** `GET /ordenes-trabajo/:id/items`. `editable` es `false` cuando la OT ya no admite cambios (H-2). */
export const otItemsSchema = z.object({
  otEstado: estadoOTSchema,
  editable: z.boolean(),
  items: z.array(otItemSchema),
});
export type OtItemsDTO = z.infer<typeof otItemsSchema>;

// --- Historial clínico (H-1, H-4) ---

export const garantiaSchema = z.object({
  meses: z.number().int().nullable(),
  km: z.number().int().nullable(),
  venceEl: fechaSchema.nullable(),
  venceKm: z.number().int().nullable(),
  estado: estadoGarantiaSchema,
});
export type GarantiaDTO = z.infer<typeof garantiaSchema>;

export const itemHistorialSchema = z.object({
  id: z.number().int(),
  tipo: tipoItemSchema,
  descripcion: z.string(),
  cantidad: z.string(),
  repuestoId: z.number().int().nullable(),
  garantia: garantiaSchema.nullable(),
  adjuntos: z.array(adjuntoSchema),
  /** Correcciones posteriores a la entrega: se muestran junto al original, nunca lo reemplazan (H-3). */
  notasCorreccion: z.array(notaCorreccionSchema),
});
export type ItemHistorialDTO = z.infer<typeof itemHistorialSchema>;

export const trabajoSubsistemaSchema = z.object({
  subsistema: subsistemaResumenSchema,
  items: z.array(itemHistorialSchema),
});
export type TrabajoSubsistemaDTO = z.infer<typeof trabajoSubsistemaSchema>;

export const servicioHistorialSchema = z.object({
  otId: z.number().int(),
  ingresadoEn: instanteSchema,
  entregadoEn: instanteSchema,
  kmIngreso: z.number().int(),
  motivoIngreso: z.string(),
  diagnostico: z.string().nullable(),
  observaciones: z.string().nullable(),
  /**
   * Quién era el titular al ingreso. `null` para un CLIENTE en las OTs anteriores a su titularidad (H-4): el nuevo
   * dueño ve el historial técnico completo, pero no a nombre de quién estaba.
   */
  responsable: z
    .object({ id: z.number().int(), nombre: z.string(), apellido: z.string().nullable() })
    .nullable(),
  trabajos: z.array(trabajoSubsistemaSchema),
  /** La garantía que más tarda en vencer entre los ítems del servicio; `null` si ninguno la tiene. */
  garantia: z.object({ estado: estadoGarantiaSchema, venceEl: fechaSchema.nullable() }).nullable(),
  totalAdjuntos: z.number().int(),
});
export type ServicioHistorialDTO = z.infer<typeof servicioHistorialSchema>;

export const historialVehiculoSchema = z.object({
  vehiculo: z.object({
    id: z.number().int(),
    patente: z.string(),
    marca: z.string(),
    modelo: z.string(),
    anio: z.number().int().nullable(),
  }),
  /** Titular vigente. ADMIN y MECANICO lo ven; para el propio CLIENTE es él mismo. */
  titular: z.object({ nombre: z.string(), apellido: z.string().nullable() }).nullable(),
  /** `max(km_ingreso)` de las OTs del vehículo (docs/03 §4). `null` si todavía no tiene ninguna. */
  kmActual: z.number().int().nullable(),
  /** De la más reciente a la más antigua. */
  servicios: z.array(servicioHistorialSchema),
});
export type HistorialVehiculoDTO = z.infer<typeof historialVehiculoSchema>;

// --- Próximos servicios (H-5) ---

export const proximoServicioSchema = z.object({
  intervaloId: z.number().int(),
  nombre: z.string(),
  subsistema: subsistemaResumenSchema,
  /** `false`: no hay repuesto vinculado y el match fue por subsistema y texto; la UI lo aclara. */
  exacto: z.boolean(),
  nuncaRegistrado: z.boolean(),
  ultimoKm: z.number().int().nullable(),
  ultimaFecha: fechaSchema.nullable(),
  proximoKm: z.number().int().nullable(),
  proximaFecha: fechaSchema.nullable(),
  /** Negativo cuando ya se pasó. */
  faltanKm: z.number().int().nullable(),
  faltanDias: z.number().int().nullable(),
  vencido: z.boolean(),
  /** 0 a 1, para la barra de la tarjeta. */
  progreso: z.number().min(0).max(1).nullable(),
});
export type ProximoServicioDTO = z.infer<typeof proximoServicioSchema>;

export const proximosServiciosSchema = z.object({
  kmActual: z.number().int().nullable(),
  servicios: z.array(proximoServicioSchema),
});
export type ProximosServiciosDTO = z.infer<typeof proximosServiciosSchema>;
