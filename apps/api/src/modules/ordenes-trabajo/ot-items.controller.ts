import type {
  adjuntoAltaSchema,
  idParamsSchema,
  itemObservacionesSchema,
  notaCorreccionAltaSchema,
  otItemParamsSchema,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aAdjuntoDTO, aNotaCorreccionDTO, aOtItemDTO, aOtItemsDTO } from './ot-items.mapper';
import type { OtItemsService } from './ot-items.service';

type ConItem = RequestValidado<{ params: typeof otItemParamsSchema }>;

export class OtItemsController {
  constructor(private readonly otItems: OtItemsService) {}

  listar = async (req: RequestValidado<{ params: typeof idParamsSchema }>, res: Response) => {
    res.json(aOtItemsDTO(await this.otItems.listarItems(actorDe(req), req.params.id)));
  };

  editarObservaciones = async (
    req: RequestValidado<{ params: typeof otItemParamsSchema; body: typeof itemObservacionesSchema }>,
    res: Response,
  ) => {
    const { id, itemId } = req.params;
    const item = await this.otItems.editarObservaciones(id, itemId, req.body);
    // Se vuelve a pedir el listado para devolver el ítem con su subsistema y su conteo de fotos.
    const { items } = await this.otItems.listarItems(actorDe(req), id);
    const actualizado = items.find((fila) => fila.item.id === item.id);
    if (!actualizado) throw new Error(`Integridad: el ítem ${item.id} no está en su orden.`);
    res.json(aOtItemDTO(actualizado));
  };

  subirAdjunto = async (
    req: RequestValidado<{ params: typeof otItemParamsSchema; body: typeof adjuntoAltaSchema }>,
    res: Response,
  ) => {
    const { id, itemId } = req.params;
    const archivo = req.file && { buffer: req.file.buffer, mimetype: req.file.mimetype };
    const adjunto = await this.otItems.subirAdjunto(actorDe(req), id, itemId, archivo, req.body);
    res.status(201).json(aAdjuntoDTO(adjunto));
  };

  listarAdjuntos = async (req: ConItem, res: Response) => {
    const adjuntos = await this.otItems.listarAdjuntos(actorDe(req), req.params.id, req.params.itemId);
    res.json(adjuntos.map(aAdjuntoDTO));
  };

  agregarNotaCorreccion = async (
    req: RequestValidado<{ params: typeof otItemParamsSchema; body: typeof notaCorreccionAltaSchema }>,
    res: Response,
  ) => {
    const nota = await this.otItems.agregarNotaCorreccion(
      actorDe(req),
      req.params.id,
      req.params.itemId,
      req.body,
    );
    res.status(201).json(aNotaCorreccionDTO(nota));
  };
}
