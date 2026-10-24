import type {
  idParamsSchema,
  listarOrdenesTrabajoQuerySchema,
  OrdenTrabajoDetalleDTO,
  otAltaSchema,
  PaginaOrdenesTrabajoDTO,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aOrdenTrabajoDetalleDTO, aOrdenTrabajoDTO } from './ordenes-trabajo.mapper';
import type { OrdenesTrabajoService } from './ordenes-trabajo.service';

export class OrdenesTrabajoController {
  constructor(private readonly ordenesTrabajo: OrdenesTrabajoService) {}

  listar = async (req: RequestValidado<{ query: typeof listarOrdenesTrabajoQuerySchema }>, res: Response) => {
    const { ordenes, total } = await this.ordenesTrabajo.listar(req.query);
    const { page, pageSize } = req.query;
    res.json({
      data: ordenes.map(aOrdenTrabajoDTO),
      meta: { page, pageSize, total },
    } satisfies PaginaOrdenesTrabajoDTO);
  };

  // Cualquier rol autenticado llega acá; el servicio decide 404 si un CLIENTE pide una OT ajena.
  obtener = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    const detalle = await this.ordenesTrabajo.obtener(actorDe(req), req.params.id);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  crear = async (req: RequestValidado<{ body: typeof otAltaSchema }>, res: Response) => {
    const detalle = await this.ordenesTrabajo.crear(actorDe(req), req.body);
    res.status(201).json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };
}
