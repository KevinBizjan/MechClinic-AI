import type { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { type LlmClient, LlmError, type RespuestaLlm, type SolicitudLlm } from './llm-client';

const TIMEOUT_MS = 15_000;
const BACKOFF_MS = 1_000;

/** Lo único del SDK que usa el adaptador: así un test puede simular `models.generateContent` sin la red. */
export type ClienteGenAI = Pick<GoogleGenAI, 'models'>;

const esperar = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const mensajeDe = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** 5xx o timeout: vale la pena un segundo intento. Un 429 (cuota) no se reintenta (docs/04 §9). */
function esReintentable(error: unknown): boolean {
  if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) return true;
  const status = (error as { status?: unknown })?.status;
  return typeof status === 'number' && status >= 500;
}

/**
 * Adaptador de @google/genai (docs/04 §3 y §6, ADR-011). Timeout de 15 s y 1 reintento con backoff ante 5xx o
 * timeout; nunca lanza el error del SDK directamente, siempre un `LlmError` para que el dominio no dependa de
 * la forma de los errores de Gemini.
 */
export class GeminiLlmClient implements LlmClient {
  constructor(
    private readonly ai: ClienteGenAI,
    private readonly modelo: string,
  ) {}

  async generarJson(solicitud: SolicitudLlm): Promise<RespuestaLlm> {
    try {
      return await this.intentar(solicitud);
    } catch (primerError) {
      if (!esReintentable(primerError)) throw new LlmError(mensajeDe(primerError));
      await esperar(BACKOFF_MS);
      try {
        return await this.intentar(solicitud);
      } catch (segundoError) {
        throw new LlmError(mensajeDe(segundoError));
      }
    }
  }

  private async intentar(solicitud: SolicitudLlm): Promise<RespuestaLlm> {
    const inicio = performance.now();
    const res = await this.ai.models.generateContent({
      model: this.modelo,
      contents: solicitud.historial.map(({ rol, texto }) => ({ role: rol, parts: [{ text: texto }] })),
      config: {
        systemInstruction: solicitud.systemInstruction,
        temperature: solicitud.temperatura,
        maxOutputTokens: 1024,
        responseMimeType: 'application/json',
        responseJsonSchema: z.toJSONSchema(solicitud.schema),
        abortSignal: AbortSignal.timeout(TIMEOUT_MS),
        // El SDK reintenta 5xx/408/429 por su cuenta (hasta 5 intentos, backoff propio): se desactiva para que
        // la única política de reintento sea la de este adaptador (docs/04 §9: nunca ante un 429).
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
    return {
      texto: res.text ?? '',
      tokensEntrada: res.usageMetadata?.promptTokenCount ?? null,
      tokensSalida: res.usageMetadata?.candidatesTokenCount ?? null,
      latenciaMs: Math.round(performance.now() - inicio),
    };
  }
}
