import { describe, expect, it, vi } from 'vitest';
import type { AgendaService } from '../../modules/agenda/agenda.service';
import type { ConversacionesService } from '../../modules/asistente-ia/conversaciones.service';
import type { PresupuestosService } from '../../modules/presupuestos/presupuestos.service';
import { crearTareas } from '../tareas';

describe('crearTareas', () => {
  const servicios = () => ({
    agenda: { expirarPreReservasVencidas: vi.fn().mockResolvedValue(1) },
    presupuestos: { vencerPresupuestosVencidos: vi.fn().mockResolvedValue(2) },
    conversaciones: { abandonarConversacionesInactivas: vi.fn().mockResolvedValue(3) },
  });
  const tareasDe = (falsos: ReturnType<typeof servicios>) =>
    crearTareas({
      agenda: falsos.agenda as unknown as AgendaService,
      presupuestos: falsos.presupuestos as unknown as PresupuestosService,
      conversaciones: falsos.conversaciones as unknown as ConversacionesService,
    });

  it('define los tres jobs de docs/02 §7.8 con sus frecuencias', () => {
    expect(tareasDe(servicios()).map(({ nombre, expresion }) => [nombre, expresion])).toEqual([
      ['expirar-prereservas', '*/5 * * * *'],
      ['vencer-presupuestos', '10 0 * * *'],
      ['abandonar-conversaciones', '0 * * * *'],
    ]);
  });

  it('cada job llama al servicio de su módulo y devuelve cuántos registros cambió', async () => {
    const falsos = servicios();
    const [expirar, vencer, abandonar] = tareasDe(falsos);

    expect(await expirar?.ejecutar()).toBe(1);
    expect(await vencer?.ejecutar()).toBe(2);
    expect(await abandonar?.ejecutar()).toBe(3);
    expect(falsos.agenda.expirarPreReservasVencidas).toHaveBeenCalledTimes(1);
    expect(falsos.presupuestos.vencerPresupuestosVencidos).toHaveBeenCalledTimes(1);
    expect(falsos.conversaciones.abandonarConversacionesInactivas).toHaveBeenCalledTimes(1);
  });
});
