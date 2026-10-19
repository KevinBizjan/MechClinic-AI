import type { horarioHabilAltaSchema, idSmallintParamsSchema } from '@taller/shared';
import type { Request, Response } from 'express';
import type { RequestValidado } from '../../shared/http/validate';
import { aHorarioHabilDTO } from './agenda.mapper';
import type { AgendaService } from './agenda.service';

export class HorariosHabilesController {
  constructor(private readonly agenda: AgendaService) {}

  listar = async (_req: Request, res: Response) => {
    res.json((await this.agenda.listarHorarios()).map(aHorarioHabilDTO));
  };

  crear = async (req: RequestValidado<{ body: typeof horarioHabilAltaSchema }>, res: Response) => {
    res.status(201).json(aHorarioHabilDTO(await this.agenda.agregarFranja(req.body)));
  };

  quitar = async (req: RequestValidado<{ params: typeof idSmallintParamsSchema }>, res: Response) => {
    await this.agenda.quitarFranja(req.params.id);
    res.status(204).end();
  };
}
