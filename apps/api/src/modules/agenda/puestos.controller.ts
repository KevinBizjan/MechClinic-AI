import type {
  idSmallintParamsSchema,
  listarPuestosQuerySchema,
  puestoAltaSchema,
  puestoEdicionSchema,
} from '@taller/shared';
import type { Response } from 'express';
import type { RequestValidado } from '../../shared/http/validate';
import { aPuestoDTO } from './agenda.mapper';
import type { AgendaService } from './agenda.service';

export class PuestosController {
  constructor(private readonly agenda: AgendaService) {}

  listar = async (req: RequestValidado<{ query: typeof listarPuestosQuerySchema }>, res: Response) => {
    res.json((await this.agenda.listarPuestos(req.query)).map(aPuestoDTO));
  };

  crear = async (req: RequestValidado<{ body: typeof puestoAltaSchema }>, res: Response) => {
    res.status(201).json(aPuestoDTO(await this.agenda.crearPuesto(req.body)));
  };

  editar = async (
    req: RequestValidado<{ params: typeof idSmallintParamsSchema; body: typeof puestoEdicionSchema }>,
    res: Response,
  ) => {
    res.json(aPuestoDTO(await this.agenda.editarPuesto(req.params.id, req.body)));
  };
}
