import { z } from 'zod';
import { siVacioAusente } from './comun';

// Contrato del módulo clientes-vehiculos, parte vehículos (docs/requisitos/01-vehicular-clientes.md).

const PATENTE_VIEJA = /^[A-Z]{3}[0-9]{3}$/;
const PATENTE_MERCOSUR = /^[A-Z]{2}[0-9]{3}[A-Z]{2}$/;

/**
 * Patente (V-1): mayúsculas sin espacios ni guiones. Única normalización del sistema — la usan la API, la web
 * y el agente IA, así las tres coinciden (docs/requisitos/01 §4).
 */
export const patenteSchema = z
  .string()
  .transform((valor) => valor.replace(/[\s-]/g, '').toUpperCase())
  .pipe(
    z
      .string()
      .refine(
        (valor) => PATENTE_VIEJA.test(valor) || PATENTE_MERCOSUR.test(valor),
        'Ingresá una patente válida (ABC123 o AB123CD).',
      ),
  );
export type Patente = z.output<typeof patenteSchema>;

/** VIN / número de chasis: mayúsculas sin espacios, 8 a 17 caracteres alfanuméricos (docs/03 §2). */
export const vinSchema = z
  .string()
  .transform((valor) => valor.replace(/\s/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{8,17}$/, 'Ingresá un VIN o número de chasis válido.'));

/** Año del vehículo (V-7): el límite superior depende del reloj, por eso es un `refine` y no un valor fijo. */
export const anioSchema = z
  .number()
  .int()
  .min(1950, 'El año tiene que ser 1950 o posterior.')
  .refine((anio) => anio <= new Date().getFullYear() + 1, 'El año no puede ser posterior al año que viene.');

const datosVehiculoSchema = z.object({
  patente: patenteSchema,
  vin: siVacioAusente(vinSchema.nullable().optional()),
  nroMotor: siVacioAusente(
    z.string().trim().min(1, 'Ingresá el número de motor.').max(50).nullable().optional(),
  ),
  marca: z.string().trim().min(1, 'Ingresá la marca.').max(100),
  modelo: z.string().trim().min(1, 'Ingresá el modelo.').max(100),
  anio: anioSchema,
});

/**
 * `POST /vehiculos`, alta de ADMIN (mostrador) o de CLIENTE (autoservicio, V-6). `clienteId` es obligatorio
 * para el ADMIN pero el servicio lo ignora si lo manda un CLIENTE: el titular es siempre quien está
 * autenticado, nunca un id que venga del body (CLAUDE.md §6) — por eso acá es opcional y no dos schemas.
 */
export const vehiculoAltaSchema = datosVehiculoSchema.extend({
  clienteId: z.number().int().positive().optional(),
});
export type VehiculoAltaInput = z.input<typeof vehiculoAltaSchema>;
export type VehiculoAlta = z.output<typeof vehiculoAltaSchema>;

// La titularidad no se edita acá: tiene su propio comando (`POST /vehiculos/:id/transferir`).
export const vehiculoEdicionSchema = datosVehiculoSchema.partial();
export type VehiculoEdicionInput = z.input<typeof vehiculoEdicionSchema>;
export type VehiculoEdicion = z.output<typeof vehiculoEdicionSchema>;

export const transferenciaSchema = z.object({
  clienteId: z.number().int().positive(),
  desde: z.iso.date('Ingresá una fecha válida.'),
});
export type TransferenciaInput = z.input<typeof transferenciaSchema>;
export type Transferencia = z.output<typeof transferenciaSchema>;

/** `GET /vehiculos?patente=` (docs/requisitos/01 §2): ficha técnica por patente. */
export const buscarPorPatenteQuerySchema = z.object({ patente: patenteSchema });
export type BuscarPorPatenteQuery = z.output<typeof buscarPorPatenteQuerySchema>;

/** Titular vigente que se muestra en la ficha técnica; nunca el anterior salvo a ADMIN/MECANICO (docs/requisitos/01 §4). */
export const titularVehiculoSchema = z.object({
  clienteId: z.number().int(),
  nombre: z.string(),
  apellido: z.string().nullable(),
});

/** Ficha técnica (`GET /vehiculos/:id` y `GET /vehiculos?patente=`, docs/requisitos/01 §2). */
export const vehiculoSchema = z.object({
  id: z.number().int(),
  patente: z.string(),
  vin: z.string().nullable(),
  nroMotor: z.string().nullable(),
  marca: z.string(),
  modelo: z.string(),
  anio: z.number().int(),
  titular: titularVehiculoSchema.nullable(),
  /** `MAX(ordenes_trabajo.km_ingreso)` del vehículo; `null` si nunca ingresó (hasta M5 siempre es `null`). */
  kmActual: z.number().int().nullable(),
  resumenHistorial: z.object({
    otsEntregadas: z.number().int(),
    ultimaEntregaEn: z.iso.datetime({ offset: true }).nullable(),
  }),
  creadoEn: z.iso.datetime({ offset: true }),
  actualizadoEn: z.iso.datetime({ offset: true }),
});
export type VehiculoDTO = z.infer<typeof vehiculoSchema>;

export const vehiculosDeClienteSchema = z.array(vehiculoSchema);
export type VehiculosDeClienteDTO = z.infer<typeof vehiculosDeClienteSchema>;
