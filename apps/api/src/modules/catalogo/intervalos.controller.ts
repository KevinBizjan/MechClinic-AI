import type {
  idSmallintParamsSchema,
  intervaloAltaSchema,
  intervaloEdicionSchema,
  listarIntervalosQuerySchema,
} from '@taller/shared';
import type { Response } from 'express';
import type { RequestValidado } from '../../shared/http/validate';
import type { CatalogoService } from './catalogo.service';
import { aIntervaloDTO } from './intervalos.mapper';

export class IntervalosController {
  constructor(private readonly catalogo: CatalogoService) {}

  listar = async (req: RequestValidado<{ query: typeof listarIntervalosQuerySchema }>, res: Response) => {
    res.json((await this.catalogo.listarIntervalos(req.query)).map(aIntervaloDTO));
  };

  crear = async (req: RequestValidado<{ body: typeof intervaloAltaSchema }>, res: Response) => {
    res.status(201).json(aIntervaloDTO(await this.catalogo.crearIntervalo(req.body)));
  };

  editar = async (
    req: RequestValidado<{ params: typeof idSmallintParamsSchema; body: typeof intervaloEdicionSchema }>,
    res: Response,
  ) => {
    res.json(aIntervaloDTO(await this.catalogo.editarIntervalo(req.params.id, req.body)));
  };
}
