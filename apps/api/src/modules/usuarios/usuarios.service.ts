import type { EmpleadoAlta, EmpleadoEdicion, ListarEmpleadosQuery, RolUsuario } from '@taller/shared';
import { generarPasswordTemporal, hashClave, verificarClave } from '../../shared/claves';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { DatosEmpleado, FilaEmpleado, FilaUsuario, UsuariosRepository } from './usuarios.repository';

/** Lo que otros módulos ven de un usuario: nunca el hash de la contraseña. */
export interface Cuenta {
  id: number;
  email: string;
  rol: RolUsuario;
}

export interface PerfilEmpleado {
  empleadoId: number;
  nombre: string;
  apellido: string;
}

/** Cierre de sesiones que provee el módulo auth; es una interfaz para que usuarios no dependa de auth. */
export interface CierreDeSesiones {
  cerrarSesionesDe(usuarioId: number, ex?: DbExecutor): Promise<void>;
}

const aCuenta = ({ id, email, rol }: FilaUsuario): Cuenta => ({ id, email, rol });

const empleadoInexistente = () => new NotFoundError('No existe ese empleado.');
const emailEnUso = () => new ConflictError('Ya hay un usuario con ese email.', { code: 'EMAIL_EN_USO' });
const sobreSiMismo = (mensaje: string) => new BusinessRuleError(mensaje, { code: 'PROPIA_CUENTA' });

/** API pública del módulo usuarios (docs/02 §4: otros módulos sólo llaman a este servicio). */
export class UsuariosService {
  constructor(
    private readonly db: Db,
    private readonly usuarios: UsuariosRepository,
    private readonly sesiones: CierreDeSesiones,
  ) {}

  /** La cuenta si el email existe, está activa y la contraseña coincide; si no, `null` sin decir por qué. */
  async verificarCredenciales(email: string, password: string): Promise<Cuenta | null> {
    const usuario = await this.usuarios.buscarPorEmail(email);
    const coincide = await verificarClave(password, usuario?.passwordHash ?? null);
    return usuario?.activo && coincide ? aCuenta(usuario) : null;
  }

  async buscarActiva(id: number, ex: DbExecutor = this.db): Promise<Cuenta | null> {
    const usuario = await this.usuarios.buscarPorId(id, ex);
    return usuario?.activo ? aCuenta(usuario) : null;
  }

  /** Los administradores con la cuenta activa: a ellos les llegan los avisos del taller (pre-reservas por confirmar). */
  async listarAdminsActivos(ex: DbExecutor = this.db): Promise<Cuenta[]> {
    return (await this.usuarios.listarActivosPorRol('ADMIN', ex)).map(aCuenta);
  }

  async existeEmail(email: string, ex: DbExecutor = this.db): Promise<boolean> {
    return (await this.usuarios.buscarPorEmail(email, ex)) !== null;
  }

  async crearCuenta(
    datos: { email: string; password: string; rol: RolUsuario },
    ex: DbExecutor = this.db,
  ): Promise<Cuenta> {
    const passwordHash = await hashClave(datos.password);
    return aCuenta(await this.usuarios.crear({ email: datos.email, passwordHash, rol: datos.rol }, ex));
  }

  async registrarIngreso(id: number, ex: DbExecutor = this.db): Promise<void> {
    await this.usuarios.registrarIngreso(id, ex);
  }

  async perfilEmpleado(usuarioId: number, ex: DbExecutor = this.db): Promise<PerfilEmpleado | null> {
    const empleado = await this.usuarios.buscarEmpleadoPorUsuario(usuarioId, ex);
    return empleado && { empleadoId: empleado.id, nombre: empleado.nombre, apellido: empleado.apellido };
  }

  /** Cambia la contraseña si `actual` coincide. Devuelve `false` si no coincide (el llamador arma el error). */
  async cambiarPassword(
    usuarioId: number,
    actual: string,
    nueva: string,
    ex: DbExecutor = this.db,
  ): Promise<boolean> {
    const usuario = await this.usuarios.buscarPorId(usuarioId, ex);
    if (!usuario || !(await verificarClave(actual, usuario.passwordHash))) return false;
    await this.usuarios.actualizarPasswordHash(usuarioId, await hashClave(nueva), ex);
    return true;
  }

  // --- Gestión de empleados (sólo ADMIN; el rol lo exige la ruta) ---

  listarEmpleados(filtros: ListarEmpleadosQuery): Promise<{ filas: FilaEmpleado[]; total: number }> {
    return this.usuarios.listarEmpleados(filtros);
  }

  async buscarEmpleado(usuarioId: number): Promise<FilaEmpleado> {
    const empleado = await this.usuarios.buscarEmpleado(usuarioId);
    if (!empleado) throw empleadoInexistente();
    return empleado;
  }

  /**
   * Alta de empleado: usuario + perfil en una transacción (S7). La contraseña temporal se devuelve una sola vez y
   * sólo se guarda su hash (decisión #11); no hay cambio obligatorio en el primer ingreso.
   */
  async crearEmpleado(datos: EmpleadoAlta): Promise<{ empleado: FilaEmpleado; passwordTemporal: string }> {
    const passwordTemporal = generarPasswordTemporal();
    const passwordHash = await hashClave(passwordTemporal);
    try {
      const empleado = await this.db.transaction(async (tx) => {
        if (await this.usuarios.buscarPorEmail(datos.email, tx)) throw emailEnUso();
        const usuario = await this.usuarios.crear({ email: datos.email, passwordHash, rol: datos.rol }, tx);
        await this.usuarios.crearEmpleado(
          usuario.id,
          { nombre: datos.nombre, apellido: datos.apellido, telefono: datos.telefono ?? null },
          tx,
        );
        return this.empleadoBloqueado(usuario.id, tx);
      });
      return { empleado, passwordTemporal };
    } catch (error) {
      // Dos altas simultáneas con el mismo email: la segunda choca con el UNIQUE.
      if (datosErrorPostgres(error).code === '23505') throw emailEnUso();
      throw error;
    }
  }

  async editarEmpleado(actor: Actor, usuarioId: number, cambios: EmpleadoEdicion): Promise<FilaEmpleado> {
    try {
      return await this.db.transaction(async (tx) => {
        const empleado = await this.empleadoBloqueado(usuarioId, tx);

        const cuenta: Partial<Pick<FilaUsuario, 'email' | 'rol'>> = {};
        if (cambios.rol !== undefined && cambios.rol !== empleado.rol) {
          // Un ADMIN que se quita el rol a sí mismo podría dejar el taller sin administradores.
          if (usuarioId === actor.usuarioId) throw sobreSiMismo('No podés cambiar tu propio rol.');
          cuenta.rol = cambios.rol;
        }
        if (cambios.email !== undefined && cambios.email !== empleado.email) {
          if (await this.usuarios.buscarPorEmail(cambios.email, tx)) throw emailEnUso();
          cuenta.email = cambios.email;
        }
        const perfil: Partial<DatosEmpleado> = {};
        if (cambios.nombre !== undefined) perfil.nombre = cambios.nombre;
        if (cambios.apellido !== undefined) perfil.apellido = cambios.apellido;
        if (cambios.telefono !== undefined) perfil.telefono = cambios.telefono;

        await this.usuarios.actualizarCuenta(usuarioId, cuenta, tx);
        await this.usuarios.actualizarEmpleado(usuarioId, perfil, tx);
        return this.empleadoBloqueado(usuarioId, tx);
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw emailEnUso();
      throw error;
    }
  }

  /** Desactiva la cuenta y cierra sus sesiones: ya no puede ingresar ni renovar el token. */
  async desactivarEmpleado(actor: Actor, usuarioId: number): Promise<FilaEmpleado> {
    if (usuarioId === actor.usuarioId) throw sobreSiMismo('No podés desactivar tu propia cuenta.');
    return this.db.transaction(async (tx) => {
      await this.empleadoBloqueado(usuarioId, tx);
      await this.usuarios.actualizarCuenta(usuarioId, { activo: false }, tx);
      await this.sesiones.cerrarSesionesDe(usuarioId, tx);
      return this.empleadoBloqueado(usuarioId, tx);
    });
  }

  async reactivarEmpleado(usuarioId: number): Promise<FilaEmpleado> {
    return this.db.transaction(async (tx) => {
      await this.empleadoBloqueado(usuarioId, tx);
      await this.usuarios.actualizarCuenta(usuarioId, { activo: true }, tx);
      return this.empleadoBloqueado(usuarioId, tx);
    });
  }

  /** Nueva contraseña temporal (decisión #11): la anterior deja de servir y se cierran sus sesiones. */
  async restablecerPassword(actor: Actor, usuarioId: number): Promise<string> {
    if (usuarioId === actor.usuarioId) {
      throw sobreSiMismo('Para tu propia cuenta usá "Cambiar contraseña" desde tu menú de usuario.');
    }
    const passwordTemporal = generarPasswordTemporal();
    const passwordHash = await hashClave(passwordTemporal);
    await this.db.transaction(async (tx) => {
      await this.empleadoBloqueado(usuarioId, tx);
      await this.usuarios.actualizarPasswordHash(usuarioId, passwordHash, tx);
      await this.sesiones.cerrarSesionesDe(usuarioId, tx);
    });
    return passwordTemporal;
  }

  /** Empleado con `FOR UPDATE`; un id de cliente o inexistente es 404. */
  private async empleadoBloqueado(usuarioId: number, tx: DbExecutor): Promise<FilaEmpleado> {
    const empleado = await this.usuarios.buscarEmpleado(usuarioId, tx, { bloquear: true });
    if (!empleado) throw empleadoInexistente();
    return empleado;
  }
}
