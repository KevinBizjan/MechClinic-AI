import type { AgendaService } from '../modules/agenda/agenda.service';
import type { ConversacionesService } from '../modules/asistente-ia/conversaciones.service';
import type { PresupuestosService } from '../modules/presupuestos/presupuestos.service';

/** Un trabajo periódico: devuelve cuántos registros cambió. Cada uno es un UPDATE idempotente (ADR-015). */
export interface TareaProgramada {
  nombre: string;
  /** Expresión cron en la zona horaria del taller. */
  expresion: string;
  ejecutar: () => Promise<number>;
}

interface Servicios {
  agenda: AgendaService;
  presupuestos: PresupuestosService;
  conversaciones: ConversacionesService;
}

/** Los 3 jobs de docs/02 §7.8. Cada uno llama al servicio del módulo dueño de la tabla. */
export function crearTareas({ agenda, presupuestos, conversaciones }: Servicios): TareaProgramada[] {
  return [
    {
      nombre: 'expirar-prereservas',
      expresion: '*/5 * * * *',
      ejecutar: () => agenda.expirarPreReservasVencidas(),
    },
    {
      nombre: 'vencer-presupuestos',
      expresion: '10 0 * * *',
      ejecutar: () => presupuestos.vencerPresupuestosVencidos(),
    },
    {
      nombre: 'abandonar-conversaciones',
      expresion: '0 * * * *',
      ejecutar: () => conversaciones.abandonarConversacionesInactivas(),
    },
  ];
}
