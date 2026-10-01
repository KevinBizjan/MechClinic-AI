import type {
  accesoWebSchema,
  ClienteAccesoWebCreadoDTO,
  clienteAltaSchema,
  clienteEdicionSchema,
  idParamsSchema,
  listarClientesQuerySchema,
  PaginaClientesDTO,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aClienteDTO } from './clientes.mapper';
import type { ClientesVehiculosService } from './clientes-vehiculos.service';
import { aVehiculoDTO } from './vehiculos.mapper';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class ClientesController {
  constructor(private readonly clientesVehiculos: ClientesVehiculosService) {}

  listar = async (req: RequestValidado<{ query: typeof listarClientesQuerySchema }>, res: Response) => {
    const { filas, total } = await this.clientesVehiculos.buscarClientes(req.query);
    const { page, pageSize } = req.query;
    res.json({ data: filas.map(aClienteDTO), meta: { page, pageSize, total } } satisfies PaginaClientesDTO);
  };

  // Cualquier rol autenticado llega acá; el servicio decide 404 si un CLIENTE pide un id ajeno.
  obtener = async (req: ConId, res: Response) => {
    res.json(aClienteDTO(await this.clientesVehiculos.obtenerCliente(actorDe(req), req.params.id)));
  };

  vehiculos = async (req: ConId, res: Response) => {
    const fichas = await this.clientesVehiculos.vehiculosDeCliente(actorDe(req), req.params.id);
    res.json(fichas.map(aVehiculoDTO));
  };

  crear = async (req: RequestValidado<{ body: typeof clienteAltaSchema }>, res: Response) => {
    res.status(201).json(aClienteDTO(await this.clientesVehiculos.crearClienteEnMostrador(req.body)));
  };

  editar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof clienteEdicionSchema }>,
    res: Response,
  ) => {
    res.json(aClienteDTO(await this.clientesVehiculos.editarCliente(req.params.id, req.body)));
  };

  habilitarAccesoWeb = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof accesoWebSchema }>,
    res: Response,
  ) => {
    const { cliente, passwordTemporal } = await this.clientesVehiculos.habilitarAccesoWeb(
      req.params.id,
      req.body.email,
    );
    // La contraseña temporal se muestra una sola vez: ningún cache la guarda.
    res.set('Cache-Control', 'no-store');
    res.json({ cliente: aClienteDTO(cliente), passwordTemporal } satisfies ClienteAccesoWebCreadoDTO);
  };
}
