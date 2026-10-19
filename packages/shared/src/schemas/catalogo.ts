import { z } from 'zod';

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
