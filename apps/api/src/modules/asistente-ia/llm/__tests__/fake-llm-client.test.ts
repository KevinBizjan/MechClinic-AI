import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { FakeLlmClient, type FixtureLlm } from '../fake-llm-client';

const schema = z.object({ mensaje: z.string() });

const fixtures: FixtureLlm[] = [
  { patron: /fren/i, salida: () => ({ mensaje: 'Frenos' }) },
  { patron: /humo|olor a nafta/i, salida: () => ({ mensaje: 'Crítico' }) },
];
const porDefecto: FixtureLlm['salida'] = ({ ultimoMensaje }) => ({ mensaje: `Genérico: ${ultimoMensaje}` });

describe('FakeLlmClient', () => {
  it('elige la fixture cuyo patrón matchea el último mensaje del cliente', async () => {
    const cliente = new FakeLlmClient(fixtures, porDefecto);
    const res = await cliente.generarJson({
      systemInstruction: 'x',
      historial: [{ rol: 'user', texto: 'Me chilla al frenar' }],
      schema,
      temperatura: 0.2,
    });
    expect(JSON.parse(res.texto)).toEqual({ mensaje: 'Frenos' });
  });

  it('usa el último mensaje del CLIENTE, no el último del historial', async () => {
    const cliente = new FakeLlmClient(fixtures, porDefecto);
    const res = await cliente.generarJson({
      systemInstruction: 'x',
      historial: [
        { rol: 'user', texto: 'Siento olor a nafta' },
        { rol: 'model', texto: '¿Desde cuándo?' },
      ],
      schema,
      temperatura: 0.2,
    });
    expect(JSON.parse(res.texto)).toEqual({ mensaje: 'Crítico' });
  });

  it('cae en la salida por defecto si ningún patrón matchea', async () => {
    const cliente = new FakeLlmClient(fixtures, porDefecto);
    const res = await cliente.generarJson({
      systemInstruction: 'x',
      historial: [{ rol: 'user', texto: 'El tapizado está gastado' }],
      schema,
      temperatura: 0.2,
    });
    expect(JSON.parse(res.texto)).toEqual({ mensaje: 'Genérico: El tapizado está gastado' });
  });

  it('nunca lanza y devuelve tokens/latencia en cero', async () => {
    const cliente = new FakeLlmClient([], porDefecto);
    const res = await cliente.generarJson({
      systemInstruction: 'x',
      historial: [],
      schema,
      temperatura: 0.2,
    });
    expect(res).toMatchObject({ tokensEntrada: 0, tokensSalida: 0, latenciaMs: 0 });
  });
});
