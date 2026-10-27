import type {
  cancelarOtSchema,
  EstadoMotorDTO,
  estadoMotorAltaSchema,
  idParamsSchema,
  listarOrdenesTrabajoQuerySchema,
  OrdenTrabajoDetalleDTO,
  otAltaSchema,
  PaginaOrdenesTrabajoDTO,
  PresupuestoDTO,
  pausarEsperaRepuestosSchema,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aPresupuestoDTO } from '../presupuestos/presupuestos.mapper';
import type { ReportesService } from '../reportes/reportes.service';
import { aEstadoMotorDTO, aOrdenTrabajoDetalleDTO, aOrdenTrabajoDTO } from './ordenes-trabajo.mapper';
import type { OrdenesTrabajoService } from './ordenes-trabajo.service';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class OrdenesTrabajoController {
  constructor(
    private readonly ordenesTrabajo: OrdenesTrabajoService,
    private readonly reportes: ReportesService,
  ) {}

  // Cualquier rol autenticado llega acá; el servicio decide qué ve cada uno (tablero completo o "mis órdenes").
  listar = async (req: RequestValidado<{ query: typeof listarOrdenesTrabajoQuerySchema }>, res: Response) => {
    const { ordenes, total } = await this.ordenesTrabajo.listar(actorDe(req), req.query);
    const { page, pageSize } = req.query;
    res.json({
      data: ordenes.map(aOrdenTrabajoDTO),
      meta: { page, pageSize, total },
    } satisfies PaginaOrdenesTrabajoDTO);
  };

  // Cualquier rol autenticado llega acá; el servicio decide 404 si un CLIENTE pide una OT ajena.
  obtener = async (req: ConId, res: Response) => {
    const detalle = await this.ordenesTrabajo.obtener(actorDe(req), req.params.id);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  crear = async (req: RequestValidado<{ body: typeof otAltaSchema }>, res: Response) => {
    const detalle = await this.ordenesTrabajo.crear(actorDe(req), req.body);
    res.status(201).json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  crearPresupuesto = async (req: ConId, res: Response) => {
    const presupuesto = await this.ordenesTrabajo.crearPresupuesto(actorDe(req), req.params.id);
    res.status(201).json(aPresupuestoDTO(presupuesto) satisfies PresupuestoDTO);
  };

  pausar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof pausarEsperaRepuestosSchema }>,
    res: Response,
  ) => {
    const detalle = await this.ordenesTrabajo.pausarEsperaRepuestos(actorDe(req), req.params.id, req.body);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  reanudar = async (req: ConId, res: Response) => {
    const detalle = await this.ordenesTrabajo.reanudar(actorDe(req), req.params.id);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  finalizar = async (req: ConId, res: Response) => {
    const detalle = await this.ordenesTrabajo.finalizar(actorDe(req), req.params.id);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  entregar = async (req: ConId, res: Response) => {
    const detalle = await this.ordenesTrabajo.entregar(actorDe(req), req.params.id);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  cancelar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof cancelarOtSchema }>,
    res: Response,
  ) => {
    const detalle = await this.ordenesTrabajo.cancelar(actorDe(req), req.params.id, req.body);
    res.json(aOrdenTrabajoDetalleDTO(detalle) satisfies OrdenTrabajoDetalleDTO);
  };

  actualizarEstadoMotor = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof estadoMotorAltaSchema }>,
    res: Response,
  ) => {
    const fila = await this.ordenesTrabajo.actualizarEstadoMotor(actorDe(req), req.params.id, req.body);
    res.json(aEstadoMotorDTO(fila) satisfies EstadoMotorDTO);
  };

  /** PDF streameado (docs/02 §9.4): ownership por propiedad, la misma que `obtener` (CLAUDE.md §6). */
  descargarPdf = async (req: ConId, res: Response) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ot-${req.params.id}.pdf"`);
    await this.reportes.generarOrdenTrabajoPdf(actorDe(req), req.params.id, res);
  };
}
