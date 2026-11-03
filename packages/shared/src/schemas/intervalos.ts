import { z } from 'zod';
import { idSmallintQuerySchema, idSmallintSchema } from './comun';

// Catálogo de intervalos de mantenimiento (M6-P4, docs/requisitos/03 §1 y H-5): no se borran, se desactivan.

const KM_MAXIMO = 2_147_483_647;
const MESES_MAXIMO = 32_767;
const MENSAJE_AL_MENOS_UNO = 'Completá al menos uno: km o meses.';

/** Un número de un formulario puede llegar como `null` (campo vacío): ambos significan "sin intervalo". */
const intervaloKm = z.number().int().positive('Tiene que ser mayor a 0.').max(KM_MAXIMO).nullable();
const intervaloMeses = z.number().int().positive('Tiene que ser mayor a 0.').max(MESES_MAXIMO).nullable();

const datosIntervaloSchema = z.object({
  nombre: z
    .string()
    .trim()
    .min(1, 'Ingresá el nombre del servicio.')
    .max(120, 'No puede superar los 120 caracteres.'),
  subsistemaId: idSmallintSchema,
  repuestoId: z.number().int().positive().nullable().optional(),
  intervaloKm: intervaloKm.optional(),
  intervaloMeses: intervaloMeses.optional(),
});

export const intervaloAltaSchema = datosIntervaloSchema.refine(
  (datos) => datos.intervaloKm != null || datos.intervaloMeses != null,
  { message: MENSAJE_AL_MENOS_UNO, path: ['intervaloKm'] },
);
export type IntervaloAltaInput = z.input<typeof intervaloAltaSchema>;
export type IntervaloAlta = z.output<typeof intervaloAltaSchema>;

/** PATCH parcial: el servicio valida el resultado final (km y meses nunca pueden quedar ambos vacíos). */
export const intervaloEdicionSchema = datosIntervaloSchema
  .extend({ activo: z.boolean() })
  .partial()
  .refine((cambios) => Object.values(cambios).some((valor) => valor !== undefined), {
    message: 'Enviá al menos un campo a modificar.',
  });
export type IntervaloEdicionInput = z.input<typeof intervaloEdicionSchema>;
export type IntervaloEdicion = z.output<typeof intervaloEdicionSchema>;

export const listarIntervalosQuerySchema = z.object({
  activo: z
    .enum(['true', 'false'])
    .transform((valor) => valor === 'true')
    .optional(),
  subsistemaId: idSmallintQuerySchema.optional(),
  q: z.string().trim().max(100).optional(),
});
export type ListarIntervalosQuery = z.output<typeof listarIntervalosQuerySchema>;

export const intervaloSchema = z.object({
  id: z.number().int(),
  nombre: z.string(),
  subsistema: z.object({ id: z.number().int(), codigo: z.string(), nombre: z.string() }),
  repuesto: z.object({ id: z.number().int(), codigo: z.string(), descripcion: z.string() }).nullable(),
  intervaloKm: z.number().int().nullable(),
  intervaloMeses: z.number().int().nullable(),
  activo: z.boolean(),
});
export type IntervaloDTO = z.infer<typeof intervaloSchema>;
export const intervalosSchema = z.array(intervaloSchema);
