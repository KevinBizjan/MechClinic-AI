import type {
  BloqueoCreadoDTO,
  bloqueoAltaSchema,
  idParamsSchema,
  listarBloqueosQuerySchema,
  VistaPreviaBloqueoDTO,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aBloqueoDTO, aTurnoAfectadoDTO } from './agenda.mapper';
import type { AgendaService } from './agenda.service';

type ConCuerpo = RequestValidado<{ body: typeof bloqueoAltaSchema }>;

export class BloqueosController {
  constructor(private readonly agenda: AgendaService) {}

  listar = async (req: RequestValidado<{ query: typeof listarBloqueosQuerySchema }>, res: Response) => {
    res.json((await this.agenda.listarBloqueos(req.query)).map(aBloqueoDTO));
  };

  vistaPrevia = async (req: ConCuerpo, res: Response) => {
    const { rango, turnosAfectados } = await this.agenda.previsualizarBloqueo(req.body);
    res.json({
      inicio: rango.inicio.toISOString(),
      fin: rango.fin.toISOString(),
      turnosAfectados: turnosAfectados.map(aTurnoAfectadoDTO),
    } satisfies VistaPreviaBloqueoDTO);
  };

  crear = async (req: ConCuerpo, res: Response) => {
    const { bloqueo, turnosAfectados } = await this.agenda.crearBloqueo(actorDe(req), req.body);
    res.status(201).json({
      bloqueo: aBloqueoDTO(bloqueo),
      turnosAfectados: turnosAfectados.map(aTurnoAfectadoDTO),
    } satisfies BloqueoCreadoDTO);
  };

  quitar = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    await this.agenda.quitarBloqueo(req.params.id);
    res.status(204).end();
  };
}
