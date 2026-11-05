import type {
  idParamsSchema,
  listarRepuestosQuerySchema,
  PaginaRepuestosDTO,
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
    const { filas, total } = await this.catalogo.listarRepuestos(req.query);
    const { page, pageSize } = req.query;
    res.json({ data: filas.map(aRepuestoDTO), meta: { page, pageSize, total } } satisfies PaginaRepuestosDTO);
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
