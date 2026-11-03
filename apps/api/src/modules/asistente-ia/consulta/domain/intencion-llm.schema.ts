import { z } from 'zod';

/**
 * Contrato del paso 1, "intención" (docs/requisitos/04 §4 y §6). Esquema plano, sin uniones complejas, por lo
 * mismo que el de triaje: compatibilidad con `responseJsonSchema` de Gemini. El LLM nunca devuelve un
 * `vehiculoId`: eso lo resuelve el backend (IA-2), nunca un dato que el modelo repita del mensaje del cliente.
 */
export const intencionConsultaLlmSchema = z.object({
  tipo: z.enum(['HISTORIAL_ITEM', 'SUGERENCIA_MANTENIMIENTO', 'FUERA_DE_ALCANCE']),
  subsistemaOItem: z.string().max(120).nullable(),
  motivoFueraDeAlcance: z.enum(['PRECIO', 'SINTOMA_NUEVO', 'OTRO_VEHICULO', 'OTRO']).nullable(),
});

export type IntencionConsultaLlm = z.infer<typeof intencionConsultaLlmSchema>;
