import { z } from 'zod';
import { montoSchema } from './comun';

// Contrato de `configuracion_taller` (M4-P3, docs/03 §3 sección 4): una sola fila que edita el ADMIN.

/** Marcas de la grilla de turnos, en minutos (CHECK de la tabla). */
export const GRANULARIDADES_TURNO_MIN = [15, 30, 60] as const;
export type GranularidadTurnoMin = (typeof GRANULARIDADES_TURNO_MIN)[number];

/** IANA ('America/Argentina/Buenos_Aires'): la valida el propio runtime, que es el que la va a usar. */
export const zonaHorariaSchema = z
  .string()
  .trim()
  .refine((zona) => {
    if (!/^[A-Za-z]/.test(zona)) return false;
    try {
      new Intl.DateTimeFormat('es-AR', { timeZone: zona });
      return true;
    } catch {
      return false;
    }
  }, 'Ingresá una zona horaria válida (p. ej. America/Argentina/Buenos_Aires).');

const enteroEntre = (minimo: number, maximo: number, campo: string) =>
  z
    .number()
    .int(`${campo} tiene que ser un número entero.`)
    .min(minimo, `${campo} no puede ser menor a ${minimo}.`)
    .max(maximo, `${campo} no puede ser mayor a ${maximo}.`);

const datosConfiguracionSchema = z.object({
  nombreTaller: z.string().trim().min(1, 'Ingresá el nombre del taller.').max(100),
  telefonoContacto: z
    .string()
    .trim()
    .regex(/^[+()\d\s-]{6,30}$/, 'Ingresá un teléfono válido.'),
  zonaHoraria: zonaHorariaSchema,
  granularidadTurnoMin: z
    .number()
    .refine(
      (minutos): minutos is GranularidadTurnoMin => GRANULARIDADES_TURNO_MIN.some((g) => g === minutos),
      {
        message: `La granularidad tiene que ser ${GRANULARIDADES_TURNO_MIN.join(', ')} minutos.`,
      },
    ),
  anticipacionMinimaMin: enteroEntre(0, 43_200, 'La anticipación'),
  horizonteAgendaDias: enteroEntre(1, 365, 'El horizonte'),
  horasExpiracionPrereserva: enteroEntre(1, 720, 'El vencimiento de la pre-reserva'),
  diasValidezPresupuesto: enteroEntre(1, 365, 'La validez del presupuesto'),
  // Se guarda como snapshot en cada ítem: cambiarla no altera presupuestos ya emitidos (docs/requisitos/02 PR-4).
  tarifaHoraManoObra: montoSchema,
});

export const configuracionEdicionSchema = datosConfiguracionSchema
  .partial()
  .refine((cambios) => Object.values(cambios).some((valor) => valor !== undefined), {
    message: 'Enviá al menos un campo a modificar.',
  });
export type ConfiguracionEdicionInput = z.input<typeof configuracionEdicionSchema>;
export type ConfiguracionEdicion = z.output<typeof configuracionEdicionSchema>;

/** Lo que ve el staff: toda la fila. */
export const configuracionSchema = z.object({
  nombreTaller: z.string(),
  telefonoContacto: z.string(),
  zonaHoraria: z.string(),
  granularidadTurnoMin: z.number().int(),
  anticipacionMinimaMin: z.number().int(),
  horizonteAgendaDias: z.number().int(),
  horasExpiracionPrereserva: z.number().int(),
  diasValidezPresupuesto: z.number().int(),
  /** String decimal (`"25000.00"`). */
  tarifaHoraManoObra: z.string(),
  actualizadoEn: z.iso.datetime({ offset: true }),
});
export type ConfiguracionDTO = z.infer<typeof configuracionSchema>;

/**
 * Lo que ve un CLIENTE: contacto y las reglas de la agenda que le afectan (hasta cuándo cancela, en cuánto se
 * libera una pre-reserva), sin tarifas ni validez de presupuestos.
 */
export const configuracionPublicaSchema = configuracionSchema.pick({
  nombreTaller: true,
  telefonoContacto: true,
  zonaHoraria: true,
  granularidadTurnoMin: true,
  anticipacionMinimaMin: true,
  horizonteAgendaDias: true,
  horasExpiracionPrereserva: true,
});
export type ConfiguracionPublicaDTO = z.infer<typeof configuracionPublicaSchema>;
