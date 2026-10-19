import type {
  idParamsSchema,
  LecturaMasivaDTO,
  listarNotificacionesQuerySchema,
  PaginaNotificacionesDTO,
} from '@taller/shared';
import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aNotificacionDTO } from './notificaciones.mapper';
import type { NotificacionesService } from './notificaciones.service';

export class NotificacionesController {
  constructor(private readonly notificaciones: NotificacionesService) {}

  listar = async (req: RequestValidado<{ query: typeof listarNotificacionesQuerySchema }>, res: Response) => {
    const { filas, total, noLeidas } = await this.notificaciones.listar(actorDe(req), req.query);
    const { page, pageSize } = req.query;
    res.json({
      data: filas.map(aNotificacionDTO),
      meta: { page, pageSize, total, noLeidas },
    } satisfies PaginaNotificacionesDTO);
  };

  leer = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    res.json(aNotificacionDTO(await this.notificaciones.marcarLeida(actorDe(req), req.params.id)));
  };

  leerTodas = async (req: Request, res: Response) => {
    const marcadas = await this.notificaciones.marcarTodasLeidas(actorDe(req));
    res.json({ marcadas } satisfies LecturaMasivaDTO);
  };
}
