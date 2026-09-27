import type {
  EmpleadoCreadoDTO,
  empleadoAltaSchema,
  empleadoEdicionSchema,
  idParamsSchema,
  listarEmpleadosQuerySchema,
  PaginaEmpleadosDTO,
} from '@taller/shared';
import type { Response } from 'express';
import { actorDe } from '../../shared/http/autenticacion';
import type { RequestValidado } from '../../shared/http/validate';
import { aEmpleadoDTO } from './usuarios.mapper';
import type { UsuariosService } from './usuarios.service';

type ConId = RequestValidado<{ params: typeof idParamsSchema }>;

export class UsuariosController {
  constructor(private readonly usuarios: UsuariosService) {}

  listar = async (req: RequestValidado<{ query: typeof listarEmpleadosQuerySchema }>, res: Response) => {
    const { filas, total } = await this.usuarios.listarEmpleados(req.query);
    const { page, pageSize } = req.query;
    res.json({ data: filas.map(aEmpleadoDTO), meta: { page, pageSize, total } } satisfies PaginaEmpleadosDTO);
  };

  obtener = async (req: ConId, res: Response) => {
    res.json(aEmpleadoDTO(await this.usuarios.buscarEmpleado(req.params.id)));
  };

  crear = async (req: RequestValidado<{ body: typeof empleadoAltaSchema }>, res: Response) => {
    const { empleado, passwordTemporal } = await this.usuarios.crearEmpleado(req.body);
    // La contraseña temporal se muestra una sola vez: ningún cache la guarda.
    res.set('Cache-Control', 'no-store');
    res.status(201).json({ empleado: aEmpleadoDTO(empleado), passwordTemporal } satisfies EmpleadoCreadoDTO);
  };

  editar = async (
    req: RequestValidado<{ params: typeof idParamsSchema; body: typeof empleadoEdicionSchema }>,
    res: Response,
  ) => {
    res.json(aEmpleadoDTO(await this.usuarios.editarEmpleado(actorDe(req), req.params.id, req.body)));
  };

  desactivar = async (req: ConId, res: Response) => {
    res.json(aEmpleadoDTO(await this.usuarios.desactivarEmpleado(actorDe(req), req.params.id)));
  };

  reactivar = async (req: ConId, res: Response) => {
    res.json(aEmpleadoDTO(await this.usuarios.reactivarEmpleado(req.params.id)));
  };

  restablecerPassword = async (req: ConId, res: Response) => {
    const passwordTemporal = await this.usuarios.restablecerPassword(actorDe(req), req.params.id);
    res.set('Cache-Control', 'no-store');
    res.json({ passwordTemporal });
  };
}
