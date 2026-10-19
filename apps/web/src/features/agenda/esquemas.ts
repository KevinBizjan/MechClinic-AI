import {
  type BloqueoAltaInput,
  type ConfiguracionDTO,
  type ConfiguracionEdicionInput,
  codigoPuestoSchema,
  configuracionEdicionSchema,
  horaDesdeSchema,
  horaHastaSchema,
  type PuestoAltaInput,
  puestoAltaSchema,
  tipoPuestoSchema,
} from '@taller/shared';
import { z } from 'zod';
import { instanteDelTaller } from '@/lib/fechas';

// Schemas sólo de formulario: llevan lo que se escribe en pantalla (textos de los inputs) y lo traducen al
// contrato de la API (`@taller/shared`), que sigue siendo quien valida de verdad.

const ORDEN_MAXIMO = 32_767;

export const puestoFormSchema = z.object({
  codigo: codigoPuestoSchema,
  nombre: puestoAltaSchema.shape.nombre,
  tipo: tipoPuestoSchema,
  // Un input de texto: vacío significa "al final" (la API lo asigna).
  orden: z
    .string()
    .trim()
    .regex(/^\d{0,5}$/, 'Ingresá un número entero.')
    .refine((valor) => valor === '' || Number(valor) <= ORDEN_MAXIMO, `No puede superar ${ORDEN_MAXIMO}.`),
});
export type PuestoForm = z.input<typeof puestoFormSchema>;

export const aPuestoDeLaApi = (valores: z.output<typeof puestoFormSchema>): PuestoAltaInput => ({
  codigo: valores.codigo,
  nombre: valores.nombre,
  tipo: valores.tipo,
  ...(valores.orden === '' ? {} : { orden: Number(valores.orden) }),
});

export const ALCANCE_TODOS = 'TODOS';

export const bloqueoFormSchema = z
  .object({
    desde: z.iso.date('Ingresá una fecha válida.'),
    hasta: z.iso.date('Ingresá una fecha válida.'),
    alcance: z.string(),
    motivo: z.string().trim().min(1, 'Ingresá el motivo.').max(200, 'No puede superar los 200 caracteres.'),
    // Sólo una parte del día: únicamente cuando el bloqueo es de un solo día.
    porHoras: z.boolean(),
    horaDesde: z.string(),
    horaHasta: z.string(),
  })
  .superRefine((datos, ctx) => {
    if (datos.hasta < datos.desde) {
      ctx.addIssue({ code: 'custom', path: ['hasta'], message: 'No puede ser anterior al primer día.' });
    }
    if (!datos.porHoras) return;
    if (datos.hasta !== datos.desde) {
      ctx.addIssue({
        code: 'custom',
        path: ['hasta'],
        message: 'Una parte del día se bloquea en un solo día.',
      });
    }
    if (!datos.horaDesde) ctx.addIssue({ code: 'custom', path: ['horaDesde'], message: 'Indicá la hora.' });
    if (!datos.horaHasta) ctx.addIssue({ code: 'custom', path: ['horaHasta'], message: 'Indicá la hora.' });
    if (datos.horaDesde && datos.horaHasta && datos.horaHasta <= datos.horaDesde) {
      ctx.addIssue({
        code: 'custom',
        path: ['horaHasta'],
        message: 'Tiene que ser posterior a la de inicio.',
      });
    }
  });
export type BloqueoForm = z.input<typeof bloqueoFormSchema>;

/**
 * El cuerpo del alta (o de la vista previa) a partir del formulario: días enteros, o un tramo del día con los
 * instantes calculados en la hora del taller. `null` mientras los datos no alcancen para pedir nada. La vista
 * previa no necesita el motivo, pero la API lo exige: se manda uno provisorio hasta que se escriba.
 */
export function aBloqueoDeLaApi(valores: BloqueoForm, { vistaPrevia = false } = {}): BloqueoAltaInput | null {
  const completos =
    vistaPrevia && valores.motivo.trim() === '' ? { ...valores, motivo: 'Vista previa' } : valores;
  const resultado = bloqueoFormSchema.safeParse(completos);
  if (!resultado.success) return null;
  const { desde, hasta, alcance, motivo, porHoras, horaDesde, horaHasta } = resultado.data;
  const puestoId = alcance === ALCANCE_TODOS ? null : Number(alcance);
  return porHoras
    ? {
        puestoId,
        motivo,
        inicio: instanteDelTaller(desde, horaDesde),
        fin: instanteDelTaller(desde, horaHasta),
      }
    : { puestoId, motivo, desde, hasta };
}

export const franjaFormSchema = z
  .object({ horaDesde: horaDesdeSchema, horaHasta: horaHastaSchema })
  .refine((franja) => franja.horaHasta > franja.horaDesde, {
    path: ['horaHasta'],
    message: 'El cierre tiene que ser posterior a la apertura.',
  });
export type FranjaForm = z.input<typeof franjaFormSchema>;

// Los números se escriben en inputs de texto y siguen siendo texto en el formulario: se validan con las reglas de
// `@taller/shared` (las mismas que aplica la API) y recién se convierten al enviar (`aParametrosDeLaApi`).
const campos = configuracionEdicionSchema.shape;
const enteroDeTexto = (regla: z.ZodType<number, number>) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, 'Ingresá un número entero.')
    .superRefine((texto, ctx) => {
      if (!/^\d+$/.test(texto)) return;
      const resultado = regla.safeParse(Number(texto));
      if (resultado.success) return;
      for (const { message } of resultado.error.issues) ctx.addIssue({ code: 'custom', message });
    });

export const parametrosFormSchema = z.object({
  nombreTaller: campos.nombreTaller.unwrap(),
  telefonoContacto: campos.telefonoContacto.unwrap(),
  tarifaHoraManoObra: campos.tarifaHoraManoObra.unwrap(),
  granularidadTurnoMin: enteroDeTexto(campos.granularidadTurnoMin.unwrap()),
  anticipacionMinimaMin: enteroDeTexto(campos.anticipacionMinimaMin.unwrap()),
  horizonteAgendaDias: enteroDeTexto(campos.horizonteAgendaDias.unwrap()),
  horasExpiracionPrereserva: enteroDeTexto(campos.horasExpiracionPrereserva.unwrap()),
  diasValidezPresupuesto: enteroDeTexto(campos.diasValidezPresupuesto.unwrap()),
});
export type ParametrosForm = z.input<typeof parametrosFormSchema>;

const CAMPOS_NUMERICOS: ReadonlySet<string> = new Set([
  'granularidadTurnoMin',
  'anticipacionMinimaMin',
  'horizonteAgendaDias',
  'horasExpiracionPrereserva',
  'diasValidezPresupuesto',
]);

/** Los campos que cambiaron, con los números ya convertidos: el PATCH de `/configuracion` es parcial. */
export function aParametrosDeLaApi(
  valores: ParametrosForm,
  modificados: Partial<Record<keyof ParametrosForm, unknown>>,
): ConfiguracionEdicionInput {
  const cambios = Object.entries(valores)
    .filter(([campo]) => modificados[campo as keyof ParametrosForm])
    .map(([campo, valor]) => [campo, CAMPOS_NUMERICOS.has(campo) ? Number(valor) : valor]);
  return Object.fromEntries(cambios);
}

export const parametrosDesdeConfiguracion = (configuracion: ConfiguracionDTO): ParametrosForm => ({
  nombreTaller: configuracion.nombreTaller,
  telefonoContacto: configuracion.telefonoContacto,
  tarifaHoraManoObra: configuracion.tarifaHoraManoObra,
  granularidadTurnoMin: String(configuracion.granularidadTurnoMin),
  anticipacionMinimaMin: String(configuracion.anticipacionMinimaMin),
  horizonteAgendaDias: String(configuracion.horizonteAgendaDias),
  horasExpiracionPrereserva: String(configuracion.horasExpiracionPrereserva),
  diasValidezPresupuesto: String(configuracion.diasValidezPresupuesto),
});
