import type {
  idParamsSchema,
  itemAltaSchema,
  itemEdicionSchema,
  itemParamsSchema,
  PresupuestoDetalleDTO,
  renglonAltaSchema,
  renglonEdicionSchema,
  renglonParamsSchema,
} from '@taller/shared';
import type { Response } from 'express';
import type { RequestValidado } from '../../shared/http/validate';
import { aPresupuestoDetalleDTO } from './presupuestos.mapper';
import type { PresupuestosService } from './presupuestos.service';

export class PresupuestosController {
  constructor(private readonly presupuestos: PresupuestosService) {}

  obtener = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    const detalle = await this.presupuestos.obtenerDetalle(req.params.id);
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  crearRenglon = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof renglonAltaSchema }>,
    res: Response,
  ) => {
    const detalle = await this.presupuestos.crearRenglon(req.params.id, req.body);
    res.status(201).json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  editarRenglon = async (
    req: RequestValidado<{ params: typeof renglonParamsSchema; body: typeof renglonEdicionSchema }>,
    res: Response,
  ) => {
    const detalle = await this.presupuestos.editarRenglon(req.params.id, req.params.renglonId, req.body);
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  eliminarRenglon = async (req: RequestValidado<{ params: typeof renglonParamsSchema }>, res: Response) => {
    const detalle = await this.presupuestos.eliminarRenglon(req.params.id, req.params.renglonId);
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  crearItem = async (
    req: RequestValidado<{ params: typeof renglonParamsSchema; body: typeof itemAltaSchema }>,
    res: Response,
  ) => {
    const detalle = await this.presupuestos.crearItem(req.params.id, req.params.renglonId, req.body);
    res.status(201).json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  editarItem = async (
    req: RequestValidado<{ params: typeof itemParamsSchema; body: typeof itemEdicionSchema }>,
    res: Response,
  ) => {
    const detalle = await this.presupuestos.editarItem(
      req.params.id,
      req.params.renglonId,
      req.params.itemId,
      req.body,
    );
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  eliminarItem = async (req: RequestValidado<{ params: typeof itemParamsSchema }>, res: Response) => {
    const detalle = await this.presupuestos.eliminarItem(
      req.params.id,
      req.params.renglonId,
      req.params.itemId,
    );
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };
}
