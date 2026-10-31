import type { LlmClient, MensajeHistorial, RespuestaLlm, SolicitudLlm } from './llm-client';

/** Una respuesta de fixture: se elige por un patrón sobre el último mensaje del cliente. */
export interface FixtureLlm {
  patron: RegExp;
  salida: (ctx: { ultimoMensaje: string; historial: MensajeHistorial[] }) => unknown;
}

const ultimoMensajeDe = (historial: MensajeHistorial[]): string =>
  [...historial].reverse().find((mensaje) => mensaje.rol === 'user')?.texto ?? '';

/**
 * Adaptador de fixtures (docs/04 §3): dev sin `GEMINI_API_KEY` y tests de integración, 100 % determinista. La
 * fixture que no matchea ningún patrón usa `porDefecto`, nunca lanza.
 */
export class FakeLlmClient implements LlmClient {
  constructor(
    private readonly fixtures: FixtureLlm[],
    private readonly porDefecto: FixtureLlm['salida'],
  ) {}

  async generarJson(solicitud: SolicitudLlm): Promise<RespuestaLlm> {
    const ultimoMensaje = ultimoMensajeDe(solicitud.historial);
    const fixture = this.fixtures.find((f) => f.patron.test(ultimoMensaje));
    const salida = fixture?.salida ?? this.porDefecto;
    const datos = salida({ ultimoMensaje, historial: solicitud.historial });
    return { texto: JSON.stringify(datos), tokensEntrada: 0, tokensSalida: 0, latenciaMs: 0 };
  }
}
