import type { RolUsuario } from '@taller/shared';
import { hashClave, verificarClave } from '../../shared/claves';
import type { Db, DbExecutor } from '../../shared/types';
import type { FilaUsuario, UsuariosRepository } from './usuarios.repository';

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

const aCuenta = ({ id, email, rol }: FilaUsuario): Cuenta => ({ id, email, rol });

/** API pública del módulo usuarios (docs/02 §4: otros módulos sólo llaman a este servicio). */
export class UsuariosService {
  constructor(
    private readonly db: Db,
    private readonly usuarios: UsuariosRepository,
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
}
