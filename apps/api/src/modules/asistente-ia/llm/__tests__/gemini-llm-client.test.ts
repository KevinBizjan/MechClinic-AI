import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { type ClienteGenAI, GeminiLlmClient } from '../gemini-llm-client';
import { LlmError } from '../llm-client';

const schema = z.object({ mensaje: z.string() });
const solicitud = {
  systemInstruction: 'x',
  historial: [{ rol: 'user' as const, texto: 'hola' }],
  schema,
  temperatura: 0.2,
};

const respuestaOk = {
  text: '{"mensaje":"ok"}',
  usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
};

const errorConStatus = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });
const errorDeTimeout = () => Object.assign(new Error('timeout'), { name: 'AbortError' });

function clienteSimulado(generateContent: ReturnType<typeof vi.fn>): ClienteGenAI {
  return { models: { generateContent } } as unknown as ClienteGenAI;
}

describe('GeminiLlmClient', () => {
  it('devuelve el texto, los tokens y la latencia en una llamada exitosa', async () => {
    const generateContent = vi.fn().mockResolvedValue(respuestaOk);
    const cliente = new GeminiLlmClient(clienteSimulado(generateContent), 'gemini-fake');

    const res = await cliente.generarJson(solicitud);

    expect(res.texto).toBe('{"mensaje":"ok"}');
    expect(res.tokensEntrada).toBe(10);
    expect(res.tokensSalida).toBe(5);
    expect(res.latenciaMs).toBeGreaterThanOrEqual(0);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('reintenta una vez ante un 5xx y devuelve el resultado del segundo intento', async () => {
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(errorConStatus(503))
      .mockResolvedValueOnce(respuestaOk);
    const cliente = new GeminiLlmClient(clienteSimulado(generateContent), 'gemini-fake');

    const res = await cliente.generarJson(solicitud);

    expect(res.texto).toBe('{"mensaje":"ok"}');
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('reintenta una vez ante un timeout', async () => {
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(errorDeTimeout())
      .mockResolvedValueOnce(respuestaOk);
    const cliente = new GeminiLlmClient(clienteSimulado(generateContent), 'gemini-fake');

    const res = await cliente.generarJson(solicitud);

    expect(res.texto).toBe('{"mensaje":"ok"}');
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('NO reintenta ante un 429 (cuota)', async () => {
    const generateContent = vi.fn().mockRejectedValueOnce(errorConStatus(429));
    const cliente = new GeminiLlmClient(clienteSimulado(generateContent), 'gemini-fake');

    await expect(cliente.generarJson(solicitud)).rejects.toThrow(LlmError);
    expect(generateContent).toHaveBeenCalledTimes(1);
  });

  it('lanza LlmError si el segundo intento también falla', async () => {
    const generateContent = vi
      .fn()
      .mockRejectedValueOnce(errorConStatus(500))
      .mockRejectedValueOnce(errorConStatus(500));
    const cliente = new GeminiLlmClient(clienteSimulado(generateContent), 'gemini-fake');

    await expect(cliente.generarJson(solicitud)).rejects.toThrow(LlmError);
    expect(generateContent).toHaveBeenCalledTimes(2);
  });

  it('nunca propaga el error crudo del SDK, siempre un LlmError', async () => {
    const generateContent = vi.fn().mockRejectedValueOnce(errorConStatus(400));
    const cliente = new GeminiLlmClient(clienteSimulado(generateContent), 'gemini-fake');

    await expect(cliente.generarJson(solicitud)).rejects.toBeInstanceOf(LlmError);
  });
});
