import { z } from 'zod';
import { criticidadSchema, decisionRenglonSchema, estadoPresupuestoSchema, tipoItemSchema } from '../enums';
import { idSmallintSchema, montoSchema } from './comun';

// Contrato de presupuestos (M5-P4, docs/requisitos/02 PR-1/PR-4/PR-5; docs/03 §4 y §8).

const instanteSchema = z.iso.datetime({ offset: true });
const descripcionSchema = (max: number) =>
  z.string().trim().min(1, 'Ingresá una descripción.').max(max, `No puede superar los ${max} caracteres.`);
const MENSAJE_SIN_CAMBIOS = 'Enviá al menos un campo a modificar.';
const soloSiHayCambios = (cambios: object) => Object.values(cambios).some((valor) => valor !== undefined);

/** `:id/:renglonId` de una ruta de renglón. */
export const renglonParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  renglonId: z.coerce.number().int().positive(),
});
export type RenglonParams = z.output<typeof renglonParamsSchema>;

/** `:id/:renglonId/:itemId` de una ruta de ítem. */
export const itemParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  renglonId: z.coerce.number().int().positive(),
  itemId: z.coerce.number().int().positive(),
});
export type ItemParams = z.output<typeof itemParamsSchema>;

/**
 * `POST /presupuestos/:id/renglones` (MECANICO, sólo si BORRADOR, PR-1). Sin `orden`, va al final, como los
 * puestos de la agenda.
 */
export const renglonAltaSchema = z.object({
  descripcion: descripcionSchema(300),
  subsistemaId: idSmallintSchema,
  criticidad: criticidadSchema,
  orden: z.number().int().min(1, 'El orden tiene que ser mayor a 0.').max(32_767).optional(),
});
export type RenglonAltaInput = z.input<typeof renglonAltaSchema>;
export type RenglonAlta = z.output<typeof renglonAltaSchema>;

/** `PATCH /presupuestos/:id/renglones/:renglonId`. `decision` no se edita acá: la deriva la respuesta del cliente. */
export const renglonEdicionSchema = renglonAltaSchema.partial().refine(soloSiHayCambios, MENSAJE_SIN_CAMBIOS);
export type RenglonEdicionInput = z.input<typeof renglonEdicionSchema>;
export type RenglonEdicion = z.output<typeof renglonEdicionSchema>;

const itemManoObraAltaSchema = z.object({
  tipo: z.literal('MANO_OBRA'),
  descripcion: descripcionSchema(300).optional(),
  // Horas; el precio_unitario sale de la tarifa vigente al cargarlo, nunca del body (snapshot, PR-4).
  cantidad: z.number().positive('Las horas tienen que ser mayores a 0.'),
});

const itemRepuestoAltaSchema = z
  .object({
    tipo: z.literal('REPUESTO'),
    // Del catálogo (descripción y precio salen de ahí, como snapshot) o libre (se cargan a mano), no ambos.
    repuestoId: z.number().int().positive().optional(),
    descripcion: descripcionSchema(300).optional(),
    precioUnitario: montoSchema.optional(),
    cantidad: z.number().positive('La cantidad tiene que ser mayor a 0.'),
  })
  .superRefine((datos, ctx) => {
    const delCatalogo = datos.repuestoId !== undefined;
    const libre = datos.descripcion !== undefined && datos.precioUnitario !== undefined;
    if (delCatalogo && (datos.descripcion !== undefined || datos.precioUnitario !== undefined)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Elegí un repuesto del catálogo o cargalo libre, no las dos cosas.',
      });
    } else if (!delCatalogo && !libre) {
      ctx.addIssue({ code: 'custom', message: 'Un repuesto libre necesita descripción y precio unitario.' });
    }
  });

/** `POST /presupuestos/:id/renglones/:renglonId/items` (MECANICO, sólo si BORRADOR). */
export const itemAltaSchema = z.discriminatedUnion('tipo', [itemManoObraAltaSchema, itemRepuestoAltaSchema]);
export type ItemAltaInput = z.input<typeof itemAltaSchema>;
export type ItemAlta = z.output<typeof itemAltaSchema>;

/**
 * `PATCH /presupuestos/:id/renglones/:renglonId/items/:itemId`: cantidad y descripción. El tipo, el repuesto y
 * el precio (siempre snapshot, PR-4) no se editan acá: se borra el ítem y se carga uno nuevo.
 */
export const itemEdicionSchema = z
  .object({
    cantidad: z.number().positive('La cantidad tiene que ser mayor a 0.').optional(),
    descripcion: descripcionSchema(300).optional(),
  })
  .refine(soloSiHayCambios, MENSAJE_SIN_CAMBIOS);
export type ItemEdicionInput = z.input<typeof itemEdicionSchema>;
export type ItemEdicion = z.output<typeof itemEdicionSchema>;

export const itemPresupuestoSchema = z.object({
  id: z.number().int(),
  tipo: tipoItemSchema,
  repuestoId: z.number().int().nullable(),
  descripcion: z.string(),
  /** Strings decimales (`numeric`): nunca `number`, para no perder precisión (CLAUDE.md §3). */
  cantidad: z.string(),
  precioUnitario: z.string(),
  subtotal: z.string(),
});
export type ItemPresupuestoDTO = z.infer<typeof itemPresupuestoSchema>;

export const renglonPresupuestoSchema = z.object({
  id: z.number().int(),
  orden: z.number().int(),
  descripcion: z.string(),
  subsistemaId: z.number().int(),
  criticidad: criticidadSchema,
  decision: decisionRenglonSchema,
  items: z.array(itemPresupuestoSchema),
});
export type RenglonPresupuestoDTO = z.infer<typeof renglonPresupuestoSchema>;

/** `v_presupuesto_totales` (docs/03 §4): siempre consumida, nunca recalculada a mano. */
export const totalesPresupuestoSchema = z.object({
  totalGeneral: z.string(),
  totalRojo: z.string(),
  totalAmarillo: z.string(),
  totalVerde: z.string(),
  totalRepuestos: z.string(),
  totalManoObra: z.string(),
  totalAprobado: z.string(),
});
export type TotalesPresupuestoDTO = z.infer<typeof totalesPresupuestoSchema>;

export const presupuestoSchema = z.object({
  id: z.number().int(),
  otId: z.number().int(),
  mecanicoId: z.number().int(),
  estado: estadoPresupuestoSchema,
  observaciones: z.string().nullable(),
  emitidoEn: instanteSchema.nullable(),
  validoHasta: z.iso.date().nullable(),
  respondidoEn: instanteSchema.nullable(),
  respondidoPor: z.number().int().nullable(),
  creadoEn: instanteSchema,
  actualizadoEn: instanteSchema,
});
export type PresupuestoDTO = z.infer<typeof presupuestoSchema>;

/** `GET /presupuestos/:id`: renglones con sus ítems y los totales de `v_presupuesto_totales`. */
export const presupuestoDetalleSchema = presupuestoSchema.extend({
  renglones: z.array(renglonPresupuestoSchema),
  totales: totalesPresupuestoSchema,
});
export type PresupuestoDetalleDTO = z.infer<typeof presupuestoDetalleSchema>;

// Contrato de emisión, anulación y respuesta (M5-P5, docs/requisitos/02 OT-2/OT-6/PR-1/PR-2/PR-3).

/** Una decisión final nunca deja un renglón `PENDIENTE` (PR-2): la responde el cliente, nunca el sistema. */
const decisionFinalSchema = decisionRenglonSchema.exclude(['PENDIENTE']);

const decisionDeRenglonSchema = z.object({
  renglonId: z.number().int().positive(),
  decision: decisionFinalSchema,
});

/**
 * `POST /presupuestos/:id/respuesta` (CLIENTE dueño, o ADMIN con nota telefónica obligatoria, PR-2): una
 * decisión por cada renglón pendiente, sin repetir ninguno.
 */
export const respuestaPresupuestoSchema = z
  .object({
    decisiones: z.array(decisionDeRenglonSchema).min(1, 'Ingresá al menos una decisión.'),
    nota: z
      .string()
      .trim()
      .min(1, 'La nota no puede estar vacía.')
      .max(500, 'No puede superar los 500 caracteres.')
      .optional(),
  })
  .superRefine(({ decisiones }, ctx) => {
    const ids = decisiones.map((d) => d.renglonId);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', message: 'No repitas el mismo renglón en la respuesta.' });
    }
  });
export type RespuestaPresupuestoInput = z.input<typeof respuestaPresupuestoSchema>;
export type RespuestaPresupuesto = z.output<typeof respuestaPresupuestoSchema>;
