import { z } from 'zod';

// Estado del motor al ingreso (docs/requisitos/02 OT-7, ADR-020): una inspección opcional e informativa por OT.
// Pensado para vehículos livianos de 12 V.

/** Rango físico de cada lectura (docs/03 `ot_inspecciones_ingreso`): fuera de esto es un error de carga (400). */
export const RANGOS_FISICOS_MOTOR = {
  temperaturaRefrigeranteC: { min: -40, max: 150 },
  presionAceiteBar: { min: 0, max: 10 },
  voltajeBateriaV: { min: 0, max: 30 },
} as const;

/**
 * Rango de referencia "normal" de cada lectura: deriva "Dentro/Fuera de rango" (ADR-009), puramente
 * informativo — no cambia el estado de la OT, no agrega renglones ni bloquea ninguna acción.
 */
export const RANGOS_REFERENCIA_MOTOR = {
  temperaturaRefrigeranteC: { min: 80, max: 105 },
  presionAceiteBar: { min: 2.5, max: 6.0 },
  voltajeBateriaV: { min: 12.4, max: 14.8 },
} as const;

export type LecturaMotor = keyof typeof RANGOS_FISICOS_MOTOR;

/** `true` si `valor` cae dentro del rango de referencia de `lectura`; los extremos cuentan como dentro. */
export function evaluarLectura(lectura: LecturaMotor, valor: number): boolean {
  const { min, max } = RANGOS_REFERENCIA_MOTOR[lectura];
  return valor >= min && valor <= max;
}

const CODIGO_OBD = /^[PCBU][0-3][0-9A-F]{3}$/;

const rangoFisico = (lectura: LecturaMotor, mensaje: string) => {
  const { min, max } = RANGOS_FISICOS_MOTOR[lectura];
  return z.number().min(min, mensaje).max(max, mensaje);
};

const codigoObdSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(CODIGO_OBD, 'Ingresá un código OBD-II válido (p. ej. P0810).'));

/**
 * `PUT /ordenes-trabajo/:id/estado-motor`: las tres lecturas son obligatorias en conjunto (no hay inspección "a
 * medias"), con `codigosObd` normalizado a mayúsculas, sin repetidos y hasta 20 (docs/requisitos/02 OT-7).
 */
export const estadoMotorAltaSchema = z.object({
  temperaturaRefrigeranteC: rangoFisico(
    'temperaturaRefrigeranteC',
    'Ingresá una temperatura entre -40 y 150 °C.',
  ).int('La temperatura es un número entero de grados.'),
  presionAceiteBar: rangoFisico('presionAceiteBar', 'Ingresá una presión entre 0 y 10 bar.').multipleOf(
    0.1,
    'Ingresá hasta un decimal.',
  ),
  voltajeBateriaV: rangoFisico('voltajeBateriaV', 'Ingresá un voltaje entre 0 y 30 V.').multipleOf(
    0.1,
    'Ingresá hasta un decimal.',
  ),
  codigosObd: z
    .array(codigoObdSchema)
    .max(20, 'Podés cargar hasta 20 códigos.')
    .refine((codigos) => new Set(codigos).size === codigos.length, 'No repitas un código OBD-II.'),
});
export type EstadoMotorAltaInput = z.input<typeof estadoMotorAltaSchema>;
export type EstadoMotorAlta = z.output<typeof estadoMotorAltaSchema>;

const lecturaMotorSchema = z.object({ valor: z.number(), enRango: z.boolean() });

/** `GET /ordenes-trabajo/:id` (ADMIN, MECANICO): `estadoMotor`, o `null` si todavía no se cargó. */
export const estadoMotorSchema = z.object({
  temperaturaRefrigerante: lecturaMotorSchema,
  presionAceite: lecturaMotorSchema,
  voltajeBateria: lecturaMotorSchema,
  codigosObd: z.array(z.string()),
  actualizadoEn: z.iso.datetime({ offset: true }),
});
export type EstadoMotorDTO = z.infer<typeof estadoMotorSchema>;
