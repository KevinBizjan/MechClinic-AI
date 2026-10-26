import { z } from 'zod';
import { estadoOTSchema, estadoVisibleOTSchema } from '../enums';
import { estadoMotorSchema } from '../estado-motor';
import { paginacionQuerySchema, paginado } from './comun';

// Contrato de órdenes de trabajo (M5-P2/P3, docs/requisitos/02 §3, docs/03 §7.2).

const instanteSchema = z.iso.datetime({ offset: true });

/**
 * `POST /ordenes-trabajo`. `turnoId` sólo si la recepción viene de un turno CONFIRMADO (pasa a INGRESADO en
 * la misma transacción); sin él, es un ingreso directo. `overrideKm.nota` es obligatoria para aceptar un
 * kilometraje menor al último registrado del vehículo (S5 de docs/03 §5.2).
 */
export const otAltaSchema = z.object({
  vehiculoId: z.number().int().positive(),
  turnoId: z.number().int().positive().optional(),
  kmIngreso: z.number().int().min(0, 'El kilometraje no puede ser negativo.'),
  motivoIngreso: z
    .string()
    .trim()
    .min(1, 'Ingresá el motivo del ingreso.')
    .max(1000, 'No puede superar los 1000 caracteres.'),
  overrideKm: z
    .object({
      nota: z
        .string()
        .trim()
        .min(1, 'La nota del override es obligatoria.')
        .max(500, 'No puede superar los 500 caracteres.'),
    })
    .optional(),
});
export type OtAltaInput = z.input<typeof otAltaSchema>;
export type OtAlta = z.output<typeof otAltaSchema>;

/**
 * `POST /ordenes-trabajo/:id/pausar-espera-repuestos` (MECANICO, OT-3). `motivo` es obligatorio y se guarda
 * como nota en `ot_historial_estados`; `fechaEstimada` no tiene columna dedicada en el MVP y se suma al texto.
 */
export const pausarEsperaRepuestosSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, 'El motivo es obligatorio.')
    .max(500, 'No puede superar los 500 caracteres.'),
  fechaEstimada: z.iso.date().optional(),
});
export type PausarEsperaRepuestosInput = z.input<typeof pausarEsperaRepuestosSchema>;
export type PausarEsperaRepuestos = z.output<typeof pausarEsperaRepuestosSchema>;

/** `POST /ordenes-trabajo/:id/cancelar` (ADMIN, sólo desde PENDIENTE). El motivo es obligatorio. */
export const cancelarOtSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(1, 'El motivo es obligatorio.')
    .max(500, 'No puede superar los 500 caracteres.'),
});
export type CancelarOtInput = z.input<typeof cancelarOtSchema>;
export type CancelarOt = z.output<typeof cancelarOtSchema>;

/** Estados separados por coma: `?estado=PENDIENTE,EN_REPARACION`. */
const estadosOtQuerySchema = z
  .string()
  .transform((texto) => texto.split(',').map((estado) => estado.trim()))
  .pipe(z.array(estadoOTSchema).min(1));

/** `GET /ordenes-trabajo` (tablero del taller): filtros por estado y mecánico, paginado. */
export const listarOrdenesTrabajoQuerySchema = paginacionQuerySchema.extend({
  estado: estadosOtQuerySchema.optional(),
  mecanicoId: z.coerce.number().int().positive().optional(),
});
export type ListarOrdenesTrabajoQuery = z.output<typeof listarOrdenesTrabajoQuerySchema>;

const otHistorialEstadoSchema = z.object({
  estadoAnterior: estadoOTSchema.nullable(),
  estadoNuevo: estadoOTSchema,
  usuarioId: z.number().int(),
  nota: z.string().nullable(),
  creadoEn: instanteSchema,
});
export type OtHistorialEstadoDTO = z.infer<typeof otHistorialEstadoSchema>;

export const ordenTrabajoSchema = z.object({
  id: z.number().int(),
  estado: estadoOTSchema,
  estadoVisible: estadoVisibleOTSchema,
  vehiculo: z.object({
    id: z.number().int(),
    patente: z.string(),
    marca: z.string(),
    modelo: z.string(),
  }),
  cliente: z.object({ id: z.number().int(), nombre: z.string(), apellido: z.string().nullable() }),
  /** El presupuesto `BORRADOR` o `EMITIDO` de esta OT (ADR-017); `null` si no hay uno en curso. */
  presupuestoVigenteId: z.number().int().nullable(),
  turnoId: z.number().int().nullable(),
  mecanicoId: z.number().int().nullable(),
  kmIngreso: z.number().int(),
  motivoIngreso: z.string(),
  diagnostico: z.string().nullable(),
  observaciones: z.string().nullable(),
  ingresadoEn: instanteSchema,
  finalizadoEn: instanteSchema.nullable(),
  entregadoEn: instanteSchema.nullable(),
  creadoPor: z.number().int(),
  creadoEn: instanteSchema,
  actualizadoEn: instanteSchema,
});
export type OrdenTrabajoDTO = z.infer<typeof ordenTrabajoSchema>;

/**
 * `GET /ordenes-trabajo/:id`: suma el historial de estados y, sólo para ADMIN y MECANICO, `estadoMotor`
 * (`null` si no se cargó); el mapper del CLIENTE omite esta clave por completo (docs/requisitos/02 OT-7).
 * Los presupuestos e ítems llegan en M5-P4.
 */
export const ordenTrabajoDetalleSchema = ordenTrabajoSchema.extend({
  historialEstados: z.array(otHistorialEstadoSchema),
  estadoMotor: estadoMotorSchema.nullable().optional(),
});
export type OrdenTrabajoDetalleDTO = z.infer<typeof ordenTrabajoDetalleSchema>;

export const paginaOrdenesTrabajoSchema = paginado(ordenTrabajoSchema);
export type PaginaOrdenesTrabajoDTO = z.infer<typeof paginaOrdenesTrabajoSchema>;
