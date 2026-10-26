import type {
  idParamsSchema,
  itemAltaSchema,
  itemEdicionSchema,
  itemParamsSchema,
  PresupuestoDetalleDTO,
  RespuestaPresupuesto,
  renglonAltaSchema,
  renglonEdicionSchema,
  renglonParamsSchema,
  respuestaPresupuestoSchema,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import type { Actor } from '../../shared/types';
import type { ReportesService } from '../reportes/reportes.service';
import { aPresupuestoDetalleDTO } from './presupuestos.mapper';
import type { PresupuestoConDetalle, PresupuestosService } from './presupuestos.service';

/**
 * Lo que `OrdenesTrabajoService` provee para `responder()`: una interfaz propia, igual que `CierreDeSesiones`
 * en `usuarios.service.ts`, para no importar ese módulo acá y mantener acíclicas las dependencias (docs/02 §4).
 */
export interface GestorRespuestaPresupuesto {
  responderPresupuesto(
    actor: Actor,
    presupuestoId: number,
    datos: RespuestaPresupuesto,
  ): Promise<PresupuestoConDetalle>;
  /** 404 si la OT del presupuesto es de otro CLIENTE; no-op para ADMIN y MECANICO (M5-P8). */
  propietarioDePresupuesto(actor: Actor, otId: number): Promise<void>;
}

export class PresupuestosController {
  constructor(
    private readonly presupuestos: PresupuestosService,
    private readonly respuestas: GestorRespuestaPresupuesto,
    private readonly reportes: ReportesService,
  ) {}

  obtener = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    const detalle = await this.presupuestos.obtenerDetalle(req.params.id);
    await this.respuestas.propietarioDePresupuesto(actorDe(req), detalle.presupuesto.otId);
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  /** PDF streameado (docs/02 §9.4): misma propiedad que `obtener`, vía `ReportesService`. */
  descargarPdf = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="presupuesto-${req.params.id}.pdf"`);
    await this.reportes.generarPresupuestoPdf(actorDe(req), req.params.id, res);
  };

  emitir = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    const detalle = await this.presupuestos.emitir(req.params.id);
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  anular = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    const detalle = await this.presupuestos.anular(req.params.id);
    res.json(aPresupuestoDetalleDTO(detalle) satisfies PresupuestoDetalleDTO);
  };

  responder = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof respuestaPresupuestoSchema }>,
    res: Response,
  ) => {
    const detalle = await this.respuestas.responderPresupuesto(actorDe(req), req.params.id, req.body);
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
