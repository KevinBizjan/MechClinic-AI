import type {
  cancelarTurnoSchema,
  idParamsSchema,
  listarTurnosQuerySchema,
  PaginaTurnosDTO,
  reprogramarTurnoSchema,
  turnoAltaSchema,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aTurnoDTO } from './agenda.mapper';
import type { AgendaService } from './agenda.service';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class TurnosController {
  constructor(private readonly agenda: AgendaService) {}

  listar = async (req: RequestValidado<{ query: typeof listarTurnosQuerySchema }>, res: Response) => {
    const { turnos, total } = await this.agenda.listarTurnos(actorDe(req), req.query);
    const { page, pageSize } = req.query;
    res.json({ data: turnos.map(aTurnoDTO), meta: { page, pageSize, total } } satisfies PaginaTurnosDTO);
  };

  // Cualquier rol autenticado llega acá; el servicio decide 404 si un CLIENTE pide un turno ajeno.
  obtener = async (req: ConId, res: Response) => {
    res.json(aTurnoDTO(await this.agenda.obtenerTurno(actorDe(req), req.params.id)));
  };

  crear = async (req: RequestValidado<{ body: typeof turnoAltaSchema }>, res: Response) => {
    res.status(201).json(aTurnoDTO(await this.agenda.crearTurno(actorDe(req), req.body)));
  };

  confirmar = async (req: ConId, res: Response) => {
    res.json(aTurnoDTO(await this.agenda.confirmarTurno(req.params.id)));
  };

  cancelar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof cancelarTurnoSchema }>,
    res: Response,
  ) => {
    res.json(aTurnoDTO(await this.agenda.cancelarTurno(actorDe(req), req.params.id, req.body)));
  };

  marcarAusente = async (req: ConId, res: Response) => {
    res.json(aTurnoDTO(await this.agenda.marcarAusente(req.params.id)));
  };

  reprogramar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof reprogramarTurnoSchema }>,
    res: Response,
  ) => {
    res.json(aTurnoDTO(await this.agenda.reprogramarTurno(req.params.id, req.body)));
  };
}
