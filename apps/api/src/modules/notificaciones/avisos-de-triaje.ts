import type { Logger } from 'pino';
import type { EventBus, EventoDe } from '../../shared/events';
import type { UsuariosService } from '../usuarios/usuarios.service';
import type { NotificacionesService } from './notificaciones.service';

interface Dependencias {
  usuarios: UsuariosService;
  notificaciones: NotificacionesService;
  logger: Logger;
}

/**
 * Suscriptor del Observer (docs/04 §9): cuando el asistente deriva una conversación a una persona (límite de
 * mensajes, fallo persistente del LLM o el cliente lo pidió), el ADMIN se entera para retomarla. Sólo aviso
 * in-app: no hay un correo definido para este evento todavía.
 */
export class AvisosDeTriaje {
  constructor(private readonly deps: Dependencias) {}

  registrar(bus: EventBus): void {
    bus.suscribir('triaje.derivado', (evento) => this.avisarALosAdmins(evento));
  }

  private async avisarALosAdmins(evento: EventoDe<'triaje.derivado'>): Promise<void> {
    for (const admin of await this.deps.usuarios.listarAdminsActivos()) {
      try {
        await this.deps.notificaciones.crear(admin.id, {
          tipo: evento.tipo,
          titulo: 'El asistente derivó una conversación',
          cuerpo: `La conversación ${evento.conversacionId} del asistente necesita que alguien del taller la retome.`,
          ruta: null,
        });
      } catch (error) {
        this.deps.logger.error({ err: error, evento: evento.tipo }, 'No se pudo guardar la notificación');
      }
    }
  }
}
