import type {
  buscarPorPatenteQuerySchema,
  idParamsSchema,
  transferenciaSchema,
  vehiculoAltaSchema,
  vehiculoEdicionSchema,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import type { ClientesVehiculosService } from './clientes-vehiculos.service';
import { aVehiculoDTO } from './vehiculos.mapper';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class VehiculosController {
  constructor(private readonly clientesVehiculos: ClientesVehiculosService) {}

  buscarPorPatente = async (
    req: RequestValidado<{ query: typeof buscarPorPatenteQuerySchema }>,
    res: Response,
  ) => {
    const ficha = await this.clientesVehiculos.fichaTecnicaPorPatente(actorDe(req), req.query.patente);
    res.json(aVehiculoDTO(ficha));
  };

  obtener = async (req: ConId, res: Response) => {
    const ficha = await this.clientesVehiculos.fichaTecnicaPorId(actorDe(req), req.params.id);
    res.json(aVehiculoDTO(ficha));
  };

  crear = async (req: RequestValidado<{ body: typeof vehiculoAltaSchema }>, res: Response) => {
    const ficha = await this.clientesVehiculos.crearVehiculo(actorDe(req), req.body);
    res.status(201).json(aVehiculoDTO(ficha));
  };

  editar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof vehiculoEdicionSchema }>,
    res: Response,
  ) => {
    res.json(aVehiculoDTO(await this.clientesVehiculos.editarVehiculo(req.params.id, req.body)));
  };

  transferir = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof transferenciaSchema }>,
    res: Response,
  ) => {
    const ficha = await this.clientesVehiculos.transferir(req.params.id, req.body);
    res.json(aVehiculoDTO(ficha));
  };
}
