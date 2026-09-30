import type { ClienteAlta, ClienteEdicion, ListarClientesQuery, TipoDocumento } from '@taller/shared';
import { generarPasswordTemporal } from '../../shared/claves';
import { ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { UsuariosService } from '../usuarios/usuarios.service';
import type { ClientesRepository, FilaCliente } from './clientes.repository';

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

const clienteInexistente = () => new NotFoundError('No existe ese cliente.');
const documentoEnUso = () =>
  new ConflictError('Ya existe un cliente con ese documento. Buscalo en vez de crearlo de nuevo.', {
    code: 'DOCUMENTO_EN_USO',
  });
const emailEnUso = () => new ConflictError('Ya hay un usuario con ese email.', { code: 'EMAIL_EN_USO' });
const accesoYaHabilitado = () =>
  new ConflictError('Este cliente ya tiene acceso web habilitado.', { code: 'ACCESO_YA_HABILITADO' });

/**
 * API pública del módulo clientes-vehiculos (docs/02 §4: otros módulos sólo llaman a este servicio).
 * M3 suma el alta en mostrador, la búsqueda, la edición y "habilitar acceso web" sobre lo que ya
 * usaba el registro web (M2-P2); P3 suma vehículos y titularidades.
 */
export class ClientesVehiculosService {
  constructor(
    private readonly db: Db,
    private readonly clientes: ClientesRepository,
    // Módulo usuarios: la cuenta de "habilitar acceso web" se crea por su servicio público, nunca por su repositorio.
    private readonly usuarios: UsuariosService,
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

  // --- Gestión de clientes en mostrador (M3-P2) ---

  buscarClientes(filtros: ListarClientesQuery): Promise<{ filas: FilaCliente[]; total: number }> {
    return this.clientes.buscar(filtros);
  }

  /** CLIENTE sólo puede leer su propio registro; uno ajeno es 404, no 403 (CLAUDE.md §6). */
  async obtenerCliente(actor: Actor, id: number): Promise<FilaCliente> {
    const cliente = await this.clientes.buscarPorId(id);
    if (!cliente || (actor.rol === 'CLIENTE' && actor.clienteId !== cliente.id)) throw clienteInexistente();
    return cliente;
  }

  /** Alta en mostrador (V-4): documento único entre clientes. */
  async crearClienteEnMostrador(datos: ClienteAlta): Promise<FilaCliente> {
    if (await this.clientes.existePorDocumento(datos.tipoDocumento, datos.nroDocumento)) {
      throw documentoEnUso();
    }
    try {
      return await this.clientes.crear({
        usuarioId: null,
        nombre: datos.nombre,
        apellido: datos.apellido ?? null,
        tipoDocumento: datos.tipoDocumento,
        nroDocumento: datos.nroDocumento,
        telefono: datos.telefono,
        email: datos.email ?? null,
      });
    } catch (error) {
      // Dos altas simultáneas con el mismo documento: la segunda choca con `uq_clientes_documento`.
      if (datosErrorPostgres(error).code === '23505') throw documentoEnUso();
      throw error;
    }
  }

  async editarCliente(id: number, cambios: ClienteEdicion): Promise<FilaCliente> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.clienteBloqueado(id, tx);
        await this.clientes.actualizar(id, cambios, tx);
        return this.clienteBloqueado(id, tx);
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw documentoEnUso();
      throw error;
    }
  }

  /**
   * "Habilitar acceso web" (decisión #3 de docs/plan/README.md §5): crea la cuenta CLIENTE con una temporal
   * que se devuelve una sola vez y vincula `clientes.usuario_id`, todo en una transacción.
   */
  async habilitarAccesoWeb(
    clienteId: number,
    email: string,
  ): Promise<{ cliente: FilaCliente; passwordTemporal: string }> {
    const passwordTemporal = generarPasswordTemporal();
    try {
      const cliente = await this.db.transaction(async (tx) => {
        const actual = await this.clienteBloqueado(clienteId, tx);
        if (actual.usuarioId !== null) throw accesoYaHabilitado();
        const cuenta = await this.usuarios.crearCuenta(
          { email, password: passwordTemporal, rol: 'CLIENTE' },
          tx,
        );
        await this.clientes.guardarUsuarioId(clienteId, cuenta.id, tx);
        return this.clienteBloqueado(clienteId, tx);
      });
      return { cliente, passwordTemporal };
    } catch (error) {
      // Dos habilitaciones simultáneas con el mismo email: la segunda choca con el UNIQUE de usuarios.email.
      if (datosErrorPostgres(error).code === '23505') throw emailEnUso();
      throw error;
    }
  }

  /** Cliente con `FOR UPDATE`; un id inexistente es 404. */
  private async clienteBloqueado(id: number, tx: DbExecutor): Promise<FilaCliente> {
    const cliente = await this.clientes.buscarPorId(id, tx, { bloquear: true });
    if (!cliente) throw clienteInexistente();
    return cliente;
  }
}
