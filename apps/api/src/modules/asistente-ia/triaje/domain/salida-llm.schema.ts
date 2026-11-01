import { z } from 'zod';

/**
 * Contrato de salida del LLM (docs/04 §6). Esquema plano a propósito (sin uniones complejas) para maximizar
 * la compatibilidad con `responseJsonSchema` de Gemini. `codigosSubsistema` llega desde la taxonomía activa
 * en la BD: así se amplía sin tocar este archivo.
 */
export const crearSalidaTriajeSchema = (codigosSubsistema: [string, ...string[]]) =>
  z.object({
    mensaje: z.string().min(1).max(600),
    ficha: z.object({
      vehiculoNuevo: z
        .object({
          patente: z.string().nullable(),
          marca: z.string().nullable(),
          modelo: z.string().nullable(),
          anio: z.number().int().nullable(),
        })
        .nullable(),
      sintomas: z
        .array(
          z.object({
            descripcion: z.string().max(300),
            cuandoOcurre: z.string().max(200).nullable(),
            desdeCuando: z.string().max(100).nullable(),
          }),
        )
        .max(10),
      subsistema: z.enum(codigosSubsistema).nullable(),
      severidad: z.enum(['BAJA', 'MEDIA', 'ALTA', 'CRITICA']).nullable(),
      confianza: z.number().min(0).max(1).nullable(),
      senalesAlerta: z.array(z.string().max(120)).max(5),
    }),
    resumenTecnico: z.string().max(1200).nullable(),
    pideHumano: z.boolean(),
  });

export type SalidaTriaje = z.infer<ReturnType<typeof crearSalidaTriajeSchema>>;
export type FichaLlm = SalidaTriaje['ficha'];
export type SintomaTriaje = FichaLlm['sintomas'][number];
export type VehiculoNuevoTriaje = NonNullable<FichaLlm['vehiculoNuevo']>;
