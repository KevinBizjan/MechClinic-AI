import type {
  ConversacionConsultaDTO,
  idParamsSchema,
  iniciarConsultaSchema,
  mensajeConsultaSchema,
} from '@taller/shared';
import type { Response } from 'express';
import { actorClienteDe } from '../../../shared/http/autenticacion';
import type { RequestValidado } from '../../../shared/http/validate';
import type { AgenteConsultaFacade } from './agente-consulta.facade';
import { aConversacionConsultaDTO } from './consulta.mapper';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class ConsultaController {
  constructor(private readonly facade: AgenteConsultaFacade) {}

  iniciar = async (req: RequestValidado<{ body: typeof iniciarConsultaSchema }>, res: Response) => {
    const estado = await this.facade.iniciar(actorClienteDe(req), req.body.vehiculoId);
    res.status(201).json(aConversacionConsultaDTO(estado) satisfies ConversacionConsultaDTO);
  };

  obtener = async (req: ConId, res: Response) => {
    const estado = await this.facade.obtener(actorClienteDe(req), req.params.id);
    res.json(aConversacionConsultaDTO(estado) satisfies ConversacionConsultaDTO);
  };

  mandarMensaje = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof mensajeConsultaSchema }>,
    res: Response,
  ) => {
    const estado = await this.facade.procesarMensaje(actorClienteDe(req), req.params.id, req.body);
    res.json(aConversacionConsultaDTO(estado) satisfies ConversacionConsultaDTO);
  };
}
