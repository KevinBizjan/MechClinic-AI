import type { Logger } from 'pino';
import { describe, expect, it, vi } from 'vitest';
import { iniciarJobs, type Programar } from '../programador';
import type { TareaProgramada } from '../tareas';

interface Registro {
  expresion: string;
  funcion: () => Promise<void>;
  opciones: { timezone: string; name: string };
  stop: ReturnType<typeof vi.fn>;
}

/** `programar` falso: guarda lo que se agenda para poder "disparar" cada job a mano. */
function programadorFalso() {
  const registros: Registro[] = [];
  const programar: Programar = (expresion, funcion, opciones) => {
    const stop = vi.fn();
    registros.push({ expresion, funcion, opciones, stop });
    return { stop };
  };
  return { registros, programar };
}

const logger = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });
const comoLogger = (falso: ReturnType<typeof logger>) => falso as unknown as Logger;

const tarea = (
  nombre: string,
  ejecutar: TareaProgramada['ejecutar'],
  expresion = '*/5 * * * *',
): TareaProgramada => ({
  nombre,
  expresion,
  ejecutar,
});

describe('iniciarJobs', () => {
  it('agenda cada tarea con su expresión, en la zona del taller', () => {
    const { registros, programar } = programadorFalso();

    iniciarJobs([tarea('a', async () => 0, '*/5 * * * *'), tarea('b', async () => 0, '10 0 * * *')], {
      logger: comoLogger(logger()),
      zona: 'America/Argentina/Buenos_Aires',
      programar,
    });

    expect(registros.map((r) => [r.expresion, r.opciones])).toEqual([
      ['*/5 * * * *', { timezone: 'America/Argentina/Buenos_Aires', name: 'a' }],
      ['10 0 * * *', { timezone: 'America/Argentina/Buenos_Aires', name: 'b' }],
    ]);
  });

  it('al dispararse ejecuta la tarea y loguea cuántos registros cambió', async () => {
    const { registros, programar } = programadorFalso();
    const log = logger();
    const ejecutar = vi.fn().mockResolvedValue(3);
    iniciarJobs([tarea('expirar', ejecutar)], { logger: comoLogger(log), zona: 'UTC', programar });

    await registros[0]?.funcion();

    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(log.info).toHaveBeenCalledWith({ job: 'expirar', cambios: 3 }, 'Job ejecutado');
  });

  it('si no cambió nada no ensucia el log', async () => {
    const { registros, programar } = programadorFalso();
    const log = logger();
    iniciarJobs([tarea('expirar', async () => 0)], { logger: comoLogger(log), zona: 'UTC', programar });

    await registros[0]?.funcion();

    expect(log.info).not.toHaveBeenCalledWith(expect.objectContaining({ job: 'expirar' }), 'Job ejecutado');
  });

  it('una tarea que falla se loguea sin tumbar al programador, y el disparo siguiente corre', async () => {
    const { registros, programar } = programadorFalso();
    const log = logger();
    const ejecutar = vi.fn().mockRejectedValueOnce(new Error('la base no responde')).mockResolvedValueOnce(1);
    iniciarJobs([tarea('expirar', ejecutar)], { logger: comoLogger(log), zona: 'UTC', programar });

    await expect(registros[0]?.funcion()).resolves.toBeUndefined();
    await registros[0]?.funcion();

    expect(log.error).toHaveBeenCalledWith(
      expect.objectContaining({ job: 'expirar' }),
      'Falló un job programado',
    );
    expect(ejecutar).toHaveBeenCalledTimes(2);
  });

  it('un disparo mientras la tarea anterior sigue corriendo se omite', async () => {
    const { registros, programar } = programadorFalso();
    const log = logger();
    let terminar: () => void = () => {};
    const ejecutar = vi.fn(
      () =>
        new Promise<number>((resolver) => {
          terminar = () => resolver(0);
        }),
    );
    iniciarJobs([tarea('lento', ejecutar)], { logger: comoLogger(log), zona: 'UTC', programar });

    const primero = registros[0]?.funcion();
    await registros[0]?.funcion();

    expect(ejecutar).toHaveBeenCalledTimes(1);
    expect(log.warn).toHaveBeenCalledWith(
      { job: 'lento' },
      'El job anterior sigue corriendo: se omite este disparo',
    );

    terminar();
    await primero;
    // Liberado el anterior, el disparo siguiente vuelve a correr.
    const tercero = registros[0]?.funcion();
    expect(ejecutar).toHaveBeenCalledTimes(2);
    terminar();
    await tercero;
  });

  it('las tareas no se bloquean entre sí', async () => {
    const { registros, programar } = programadorFalso();
    let terminar: () => void = () => {};
    const lenta = vi.fn(() => new Promise<number>((resolver) => (terminar = () => resolver(0))));
    const rapida = vi.fn().mockResolvedValue(0);
    iniciarJobs([tarea('lenta', lenta), tarea('rapida', rapida)], {
      logger: comoLogger(logger()),
      zona: 'UTC',
      programar,
    });

    const enCurso = registros[0]?.funcion();
    await registros[1]?.funcion();

    expect(rapida).toHaveBeenCalledTimes(1);
    terminar();
    await enCurso;
  });

  it('detener frena todas las tareas agendadas', async () => {
    const { registros, programar } = programadorFalso();
    const jobs = iniciarJobs([tarea('a', async () => 0), tarea('b', async () => 0)], {
      logger: comoLogger(logger()),
      zona: 'UTC',
      programar,
    });

    await jobs.detener();

    expect(registros.every((r) => r.stop.mock.calls.length === 1)).toBe(true);
  });
});
