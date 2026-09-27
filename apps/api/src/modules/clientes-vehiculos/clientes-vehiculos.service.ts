import type { TipoDocumento } from '@taller/shared';
import type { Db, DbExecutor } from '../../shared/types';
import type { ClientesRepository } from './clientes.repository';

export interface DatosNuevoCliente {
  usuarioId: number | null;
  nombre: string;
  apellido: string | null;
  tipoDocumento: TipoDocumento;
  nroDocumento: string;
  telefono: string;
  email: string | null;
}

export interface PerfilCliente {
  clienteId: number;
  nombre: string;
  apellido: string | null;
}

/**
 * API pública del módulo clientes-vehiculos. Por ahora sólo lo que necesita el registro web (M2-P2);
 * M3 suma el alta en mostrador, los vehículos y las titularidades.
 */
export class ClientesVehiculosService {
  constructor(
    private readonly db: Db,
    private readonly clientes: ClientesRepository,
  ) {}

  existeClienteConDocumento(
    tipoDocumento: TipoDocumento,
    nroDocumento: string,
    ex: DbExecutor = this.db,
  ): Promise<boolean> {
    return this.clientes.existePorDocumento(tipoDocumento, nroDocumento, ex);
  }

  async crearCliente(datos: DatosNuevoCliente, ex: DbExecutor = this.db): Promise<{ id: number }> {
    const { id } = await this.clientes.crear(datos, ex);
    return { id };
  }

  async perfilPorUsuario(usuarioId: number, ex: DbExecutor = this.db): Promise<PerfilCliente | null> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId, ex);
    return cliente && { clienteId: cliente.id, nombre: cliente.nombre, apellido: cliente.apellido };
  }
}
