import type { Request, Response } from 'express';
import type { CatalogoService } from './catalogo.service';
import { aSubsistemaDTO } from './subsistemas.mapper';

export class SubsistemasController {
  constructor(private readonly catalogo: CatalogoService) {}

  listar = async (_req: Request, res: Response) => {
    res.json((await this.catalogo.listarSubsistemasActivos()).map(aSubsistemaDTO));
  };
}
