import type { ListarNotificacionesQuery } from '@taller/shared';
import { NotFoundError } from '../../shared/errors/app-error';
import type { Actor } from '../../shared/types';
import type { FilaNotificacion, NotificacionesRepository } from './notificaciones.repository';

export interface DatosNotificacion {
  /** Tipo del evento de dominio que la originó. */
  tipo: string;
  titulo: string;
  cuerpo: string;
  ruta: string | null;
}

/**
 * API pública del módulo notificaciones (docs/02 §4). Cada usuario ve sólo las suyas: el filtro por dueño va
 * siempre con el `usuarioId` del actor autenticado, nunca con un id del request (CLAUDE.md §6).
 */
export class NotificacionesService {
  constructor(private readonly notificaciones: NotificacionesRepository) {}

  crear(usuarioId: number, datos: DatosNotificacion): Promise<FilaNotificacion> {
    return this.notificaciones.crear({ usuarioId, ...datos });
  }

  async listar(
    actor: Actor,
    filtros: ListarNotificacionesQuery,
  ): Promise<{ filas: FilaNotificacion[]; total: number; noLeidas: number }> {
    const { filas, total } = await this.notificaciones.listarDeUsuario(actor.usuarioId, filtros);
    const noLeidas = await this.notificaciones.contarNoLeidas(actor.usuarioId);
    return { filas, total, noLeidas };
  }

  /** Una notificación ajena es un 404, igual que una inexistente (CLAUDE.md §6). */
  async marcarLeida(actor: Actor, id: number): Promise<FilaNotificacion> {
    const fila = await this.notificaciones.marcarLeida(id, actor.usuarioId);
    if (!fila) throw new NotFoundError('No existe esa notificación.');
    return fila;
  }

  marcarTodasLeidas(actor: Actor): Promise<number> {
    return this.notificaciones.marcarTodasLeidas(actor.usuarioId);
  }
}
