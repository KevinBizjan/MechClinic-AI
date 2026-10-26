import type {
  idParamsSchema,
  listarRepuestosQuerySchema,
  repuestoAltaSchema,
  repuestoEdicionSchema,
} from '@taller/shared';
import type { Response } from 'express';
import type { RequestValidado } from '../../shared/http/validate';
import type { CatalogoService } from './catalogo.service';
import { aRepuestoDTO } from './repuestos.mapper';

export class RepuestosController {
  constructor(private readonly catalogo: CatalogoService) {}

  listar = async (req: RequestValidado<{ query: typeof listarRepuestosQuerySchema }>, res: Response) => {
    res.json((await this.catalogo.listarRepuestos(req.query)).map(aRepuestoDTO));
  };

  crear = async (req: RequestValidado<{ body: typeof repuestoAltaSchema }>, res: Response) => {
    res.status(201).json(aRepuestoDTO(await this.catalogo.crearRepuesto(req.body)));
  };

  editar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof repuestoEdicionSchema }>,
    res: Response,
  ) => {
    res.json(aRepuestoDTO(await this.catalogo.editarRepuesto(req.params.id, req.body)));
  };
}
