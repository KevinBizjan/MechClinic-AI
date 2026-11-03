import type { z } from 'zod';

/** Un turno de la conversación tal como lo espera el modelo (docs/04 §5.1). */
export interface MensajeHistorial {
  rol: 'user' | 'model';
  texto: string;
}

/** Lo que necesita cualquier adaptador para pedir una respuesta estructurada (docs/04 §6). */
export interface SolicitudLlm {
  systemInstruction: string;
  historial: MensajeHistorial[];
  schema: z.ZodType;
  /** 0 a 1; el triaje usa un valor bajo (extracción, no creatividad). */
  temperatura: number;
}

export interface RespuestaLlm {
  /** JSON crudo del modelo, todavía sin parsear ni validar: eso es responsabilidad de quien llama (docs/04 §7). */
  texto: string;
  tokensEntrada: number | null;
  tokensSalida: number | null;
  latenciaMs: number;
}

/** Falla de transporte (timeout, 5xx o 429) tras agotar los reintentos del adaptador (docs/04 §9). */
export class LlmError extends Error {}

/** Puerto del patrón Facade (docs/04 §3): el dominio del triaje sólo conoce esta interfaz, nunca el SDK de Gemini. */
export interface LlmClient {
  generarJson(solicitud: SolicitudLlm): Promise<RespuestaLlm>;
}
