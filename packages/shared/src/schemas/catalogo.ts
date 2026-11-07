import { z } from 'zod';
import { montoSchema, paginacionQuerySchema, paginado, siVacioAusente } from './comun';

// Contrato de la taxonomía de subsistemas (docs/03 §3, sección 4): la elige el cliente para pedir un turno y
// de ella sale la duración del turno (docs/04 §5.2).

export const subsistemaSchema = z.object({
  id: z.number().int(),
  codigo: z.string(),
  nombre: z.string(),
  /** Síntomas típicos. */
  descripcion: z.string(),
  /** Duración por defecto del turno, antes de redondearla a la granularidad. */
  duracionEstimadaMin: z.number().int(),
});
export type SubsistemaDTO = z.infer<typeof subsistemaSchema>;
export const subsistemasSchema = z.array(subsistemaSchema);

// Catálogo de repuestos (M5-P4, docs/requisitos/02 PR-1/PR-4): no se borran, se desactivan con `activo: false`.

const datosRepuestoSchema = z.object({
  codigo: z.string().trim().min(1, 'Ingresá el código.').max(50, 'No puede superar los 50 caracteres.'),
  descripcion: z
    .string()
    .trim()
    .min(1, 'Ingresá la descripción.')
    .max(300, 'No puede superar los 300 caracteres.'),
  marca: siVacioAusente(z.string().trim().max(100).nullable().optional()),
  precioReferencia: montoSchema,
});

export const repuestoAltaSchema = datosRepuestoSchema;
export type RepuestoAltaInput = z.input<typeof repuestoAltaSchema>;
export type RepuestoAlta = z.output<typeof repuestoAltaSchema>;

export const repuestoEdicionSchema = datosRepuestoSchema
  .extend({ activo: z.boolean() })
  .partial()
  .refine((cambios) => Object.values(cambios).some((valor) => valor !== undefined), {
    message: 'Enviá al menos un campo a modificar.',
  });
export type RepuestoEdicionInput = z.input<typeof repuestoEdicionSchema>;
export type RepuestoEdicion = z.output<typeof repuestoEdicionSchema>;

// Paginado (M9-P2, RNF2): el buscador del presupuesto usa el tamaño de página por defecto; el selector de
// "repuesto para un intervalo" (DialogoIntervalo, necesita el catálogo completo) pide `pageSize=500` — un
// techo más alto que el genérico de `paginacionQuerySchema` (100), pensado para ese único caso.
export const listarRepuestosQuerySchema = paginacionQuerySchema.extend({
  pageSize: z.coerce.number().int().min(1).max(500).default(20),
  activo: z
    .enum(['true', 'false'])
    .transform((valor) => valor === 'true')
    .optional(),
  q: z.string().trim().max(100).optional(),
});
export type ListarRepuestosQuery = z.output<typeof listarRepuestosQuerySchema>;

export const repuestoSchema = z.object({
  id: z.number().int(),
  codigo: z.string(),
  descripcion: z.string(),
  marca: z.string().nullable(),
  precioReferencia: z.string(),
  activo: z.boolean(),
  creadoEn: z.iso.datetime({ offset: true }),
  actualizadoEn: z.iso.datetime({ offset: true }),
});
export type RepuestoDTO = z.infer<typeof repuestoSchema>;

export const paginaRepuestosSchema = paginado(repuestoSchema);
export type PaginaRepuestosDTO = z.infer<typeof paginaRepuestosSchema>;
