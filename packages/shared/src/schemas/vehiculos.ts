import { z } from 'zod';
import { siVacioAusente } from './comun';

// Contrato del módulo clientes-vehiculos, parte vehículos (docs/requisitos/01-vehicular-clientes.md).

const PATENTE_VIEJA = /^[A-Z]{3}[0-9]{3}$/;
const PATENTE_MERCOSUR = /^[A-Z]{2}[0-9]{3}[A-Z]{2}$/;

/** Mayúsculas sin espacios ni guiones: la única normalización de patente, para la API, la web y el agente IA. */
export const normalizarPatente = (valor: string): string => valor.replace(/[\s-]/g, '').toUpperCase();

/** Patente (V-1): formato viejo o Mercosur, ya normalizada (docs/requisitos/01 §4). */
export const patenteSchema = z
  .string()
  .transform(normalizarPatente)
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

/**
 * Año del vehículo (V-7): el límite superior depende del reloj, por eso es un `refine` y no un valor fijo.
 * `coerce` porque un `<input type="number">` manda string; un número ya válido pasa igual.
 */
export const anioSchema = z.coerce
  .number()
  .int('Ingresá un año válido.')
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

/** Una titularidad de la trazabilidad (vigente o cerrada). */
export const titularidadHistorialSchema = z.object({
  clienteId: z.number().int(),
  nombre: z.string(),
  apellido: z.string().nullable(),
  desde: z.iso.date(),
  /** `null` = vigente. */
  hasta: z.iso.date().nullable(),
});
export type TitularidadHistorialDTO = z.infer<typeof titularidadHistorialSchema>;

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
  /**
   * Trazabilidad de titularidad, de la más reciente a la más vieja. Para un CLIENTE, sólo su propia entrada
   * vigente (docs/requisitos/01 §4); vacío en las respuestas que no la calculan (alta, edición, transferencia:
   * la pantalla vuelve a pedir la ficha técnica después).
   */
  historialTitularidad: z.array(titularidadHistorialSchema),
  creadoEn: z.iso.datetime({ offset: true }),
  actualizadoEn: z.iso.datetime({ offset: true }),
});
export type VehiculoDTO = z.infer<typeof vehiculoSchema>;

export const vehiculosDeClienteSchema = z.array(vehiculoSchema);
export type VehiculosDeClienteDTO = z.infer<typeof vehiculosDeClienteSchema>;
