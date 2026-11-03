import type { HistorialVehiculoDTO, idParamsSchema, ProximosServiciosDTO } from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import type { ReportesService } from '../reportes/reportes.service';
import { aHistorialVehiculoDTO, aProximosServiciosDTO } from './historial.mapper';
import type { HistorialService } from './historial.service';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class HistorialController {
  constructor(
    private readonly historial: HistorialService,
    private readonly reportes: ReportesService,
  ) {}

  // Cualquier rol autenticado llega acá; el servicio responde 404 si un CLIENTE pide un vehículo que no es suyo.
  obtener = async (req: ConId, res: Response) => {
    const historial = await this.historial.obtenerHistorial(actorDe(req), req.params.id);
    res.json(aHistorialVehiculoDTO(historial) satisfies HistorialVehiculoDTO);
  };

  proximosServicios = async (req: ConId, res: Response) => {
    const proximos = await this.historial.proximosServicios(actorDe(req), req.params.id);
    res.json(aProximosServiciosDTO(proximos) satisfies ProximosServiciosDTO);
  };

  /** PDF streameado (docs/02 §9.4) con la misma autorización y el mismo filtro H-4 que el JSON. */
  descargarPdf = async (req: ConId, res: Response) => {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="historial-vehiculo-${req.params.id}.pdf"`);
    await this.reportes.generarHistorialPdf(actorDe(req), req.params.id, res);
  };
}
