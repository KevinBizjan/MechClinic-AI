import type {
  ConversacionTriajeDTO,
  idParamsSchema,
  mensajeTriajeSchema,
  reservaTriajeSchema,
} from '@taller/shared';
import type { Request, Response } from 'express';
import { actorClienteDe } from '../../../shared/http/autenticacion';
import type { RequestValidado } from '../../../shared/http/validate';
import type { AgenteTriajeFacade } from './agente-triaje.facade';
import { aConversacionTriajeDTO } from './triaje.mapper';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class TriajeController {
  constructor(private readonly facade: AgenteTriajeFacade) {}

  iniciar = async (req: Request, res: Response) => {
    const estado = await this.facade.iniciar(actorClienteDe(req));
    res.status(201).json(aConversacionTriajeDTO(estado) satisfies ConversacionTriajeDTO);
  };

  obtener = async (req: ConId, res: Response) => {
    const estado = await this.facade.obtener(actorClienteDe(req), req.params.id);
    res.json(aConversacionTriajeDTO(estado) satisfies ConversacionTriajeDTO);
  };

  mandarMensaje = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof mensajeTriajeSchema }>,
    res: Response,
  ) => {
    const estado = await this.facade.procesarMensaje(actorClienteDe(req), req.params.id, req.body);
    res.json(aConversacionTriajeDTO(estado) satisfies ConversacionTriajeDTO);
  };

  reservar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof reservaTriajeSchema }>,
    res: Response,
  ) => {
    const estado = await this.facade.reservar(actorClienteDe(req), req.params.id, new Date(req.body.inicio));
    res.json(aConversacionTriajeDTO(estado) satisfies ConversacionTriajeDTO);
  };
}
