import pino, { type Logger } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../event-bus';
import type { EventoDominio } from '../eventos';

const silencioso = () => pino({ level: 'silent' });
const confirmado = (turnoId: number): EventoDominio => ({ tipo: 'turno.confirmado', turnoId });

describe('EventBus', () => {
  it('entrega cada evento a los suscriptores de su tipo, con el payload tipado', async () => {
    const bus = new EventBus(silencioso());
    const confirmados = vi.fn();
    const cancelados = vi.fn();
    bus.suscribir('turno.confirmado', confirmados);
    bus.suscribir('turno.cancelado', cancelados);

    bus.publicar(confirmado(7));
    await bus.vaciar();

    expect(confirmados).toHaveBeenCalledExactlyOnceWith({ tipo: 'turno.confirmado', turnoId: 7 });
    expect(cancelados).not.toHaveBeenCalled();
  });

  it('un evento puede tener varios suscriptores y todos lo reciben', async () => {
    const bus = new EventBus(silencioso());
    const [a, b] = [vi.fn(), vi.fn()];
    bus.suscribir('turno.confirmado', a);
    bus.suscribir('turno.confirmado', b);

    bus.publicar(confirmado(1));
    await bus.vaciar();

    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('publicar sin suscriptores no hace nada', async () => {
    const bus = new EventBus(silencioso());

    expect(() => bus.publicar(confirmado(1))).not.toThrow();
    await expect(bus.vaciar()).resolves.toBeUndefined();
  });

  it('un suscriptor que falla se loguea y no afecta a los demás ni a quien publica', async () => {
    const logger = { error: vi.fn() };
    const bus = new EventBus(logger as unknown as Logger);
    const sano = vi.fn();
    bus.suscribir('turno.confirmado', () => {
      throw new Error('falló en sincrónico');
    });
    bus.suscribir('turno.confirmado', async () => {
      throw new Error('falló en asincrónico');
    });
    bus.suscribir('turno.confirmado', sano);

    expect(() => bus.publicar(confirmado(1))).not.toThrow();
    await bus.vaciar();

    expect(sano).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledTimes(2);
    // Se loguea el tipo del evento, nunca su contenido.
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ evento: 'turno.confirmado' }),
      'Falló un suscriptor de eventos',
    );
  });

  it('publicar no espera a los suscriptores', async () => {
    const bus = new EventBus(silencioso());
    let terminado = false;
    bus.suscribir('turno.confirmado', async () => {
      await new Promise((resolver) => setTimeout(resolver, 20));
      terminado = true;
    });

    bus.publicar(confirmado(1));
    expect(terminado).toBe(false);

    await bus.vaciar();
    expect(terminado).toBe(true);
  });

  it('vaciar espera también a los eventos que se publican mientras tanto', async () => {
    const bus = new EventBus(silencioso());
    const llegaron: number[] = [];
    bus.suscribir('turno.confirmado', async (evento) => {
      await new Promise((resolver) => setTimeout(resolver, 5));
      llegaron.push(evento.turnoId);
      if (evento.turnoId === 1) bus.publicar(confirmado(2));
    });

    bus.publicar(confirmado(1));
    await bus.vaciar();

    expect(llegaron).toEqual([1, 2]);
  });
});
