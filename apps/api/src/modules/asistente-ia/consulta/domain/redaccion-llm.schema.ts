import { z } from 'zod';

/**
 * Contrato del paso 2, "redacción" (docs/requisitos/04 §3): el LLM sólo redacta el texto a partir de las
 * filas que ya filtró el backend — nunca devuelve fechas, km ni fuentes propias (IA-3), así que el esquema
 * de salida es deliberadamente mínimo.
 */
export const redaccionConsultaLlmSchema = z.object({
  respuesta: z.string().min(1).max(800),
});

export type RedaccionConsultaLlm = z.infer<typeof redaccionConsultaLlmSchema>;
