import type { configuracionEdicionSchema } from '@taller/shared';
import type { Request, Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import type { CatalogoService } from './catalogo.service';
import { aConfiguracionDTO } from './configuracion.mapper';

export class ConfiguracionController {
  constructor(private readonly catalogo: CatalogoService) {}

  obtener = async (req: Request, res: Response) => {
    const { rol } = actorDe(req);
    res.json(aConfiguracionDTO(await this.catalogo.obtenerConfiguracion(), rol));
  };

  editar = async (req: RequestValidado<{ body: typeof configuracionEdicionSchema }>, res: Response) => {
    const { rol } = actorDe(req);
    res.json(aConfiguracionDTO(await this.catalogo.actualizarConfiguracion(req.body), rol));
  };
}
