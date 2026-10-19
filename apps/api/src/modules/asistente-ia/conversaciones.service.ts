import type { ConversacionesRepository } from './conversaciones.repository';

const HORAS_SIN_ACTIVIDAD = 24;
const MS_POR_HORA = 3_600_000;

/** Conversaciones del asistente (docs/04 §4). M7 suma el triaje y la consulta; por ahora, el abandono por inactividad. */
export class ConversacionesService {
  constructor(
    private readonly conversaciones: ConversacionesRepository,
    // El reloj entra por constructor para fijarlo en los tests.
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  /** Cierra las conversaciones abiertas que llevan 24 h sin actividad (docs/02 §7.8). */
  abandonarConversacionesInactivas(): Promise<number> {
    const limite = new Date(this.reloj().getTime() - HORAS_SIN_ACTIVIDAD * MS_POR_HORA);
    return this.conversaciones.abandonarInactivas(limite);
  }
}
