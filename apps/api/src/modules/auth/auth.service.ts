import { createHash, randomBytes } from 'node:crypto';
import type { Registro, RolUsuario } from '@taller/shared';
import type { Logger } from 'pino';
import { ConflictError, UnauthorizedError, ValidationError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { ClientesVehiculosService } from '../clientes-vehiculos/clientes-vehiculos.service';
import type { Cuenta, UsuariosService } from '../usuarios/usuarios.service';
import type { AccessTokens } from './access-tokens';
import type { RefreshTokensRepository } from './refresh-tokens.repository';

export interface UsuarioSesion {
  id: number;
  email: string;
  rol: RolUsuario;
  nombre: string;
  apellido: string | null;
  clienteId: number | null;
  empleadoId: number | null;
}

/** Sesión recién emitida. El refresh token va sólo a la cookie; el mapper lo deja fuera del JSON. */
export interface SesionEmitida {
  accessToken: string;
  refreshToken: string;
  usuario: UsuarioSesion;
}

// Refresh opaco de 32 bytes; en la base sólo queda su SHA-256 (docs/02 §8).
const generarRefreshToken = (): string => randomBytes(32).toString('base64url');
export const hashRefreshToken = (token: string): string => createHash('sha256').update(token).digest('hex');

const credencialesInvalidas = () =>
  new UnauthorizedError('Email o contraseña incorrectos.', { code: 'CREDENCIALES_INVALIDAS' });

const sesionInvalida = () =>
  new UnauthorizedError('La sesión venció. Volvé a ingresar.', { code: 'SESION_INVALIDA' });

// 400 y no 401: el cliente HTTP de la web toma un 401 como sesión vencida y reintentaría con un refresh.
const passwordActualIncorrecta = () => {
  const mensaje = 'La contraseña actual no es correcta.';
  return new ValidationError(mensaje, {
    code: 'PASSWORD_ACTUAL_INCORRECTA',
    details: [{ campo: 'body.passwordActual', mensaje }],
  });
};

// Decisión #3 de docs/plan/README.md §5: el mismo mensaje si ya existe el email o el documento.
const registroRechazado = () =>
  new ConflictError(
    'No pudimos crear la cuenta con esos datos. Si ya sos cliente del taller, acercate al mostrador y te ayudamos.',
    { code: 'REGISTRO_RECHAZADO' },
  );

export class AuthService {
  constructor(
    private readonly db: Db,
    private readonly usuarios: UsuariosService,
    private readonly clientesVehiculos: ClientesVehiculosService,
    private readonly refreshTokens: RefreshTokensRepository,
    private readonly accessTokens: AccessTokens,
    private readonly diasRefresh: number,
    private readonly logger: Logger,
  ) {}

  async login(email: string, password: string): Promise<SesionEmitida> {
    const cuenta = await this.usuarios.verificarCredenciales(email, password);
    if (!cuenta) throw credencialesInvalidas();
    return this.db.transaction(async (tx) => {
      await this.usuarios.registrarIngreso(cuenta.id, tx);
      return this.emitirSesion(cuenta, tx);
    });
  }

  /** Rota el refresh token (ADR-005). Si llega uno ya rotado, alguien más lo tiene: se cierran todas las sesiones. */
  async refresh(refreshToken: string | null): Promise<SesionEmitida> {
    if (!refreshToken) throw sesionInvalida();
    const sesion = await this.db.transaction(async (tx) => {
      const token = await this.refreshTokens.bloquearPorHash(hashRefreshToken(refreshToken), tx);
      if (!token) return null;
      if (token.rotado) {
        await this.refreshTokens.revocarTodasDelUsuario(token.usuarioId, null, tx);
        this.logger.warn(
          { usuarioId: token.usuarioId },
          'Reuso de refresh token: se revocan todas las sesiones',
        );
        return null;
      }
      if (token.revocado || token.vencido) return null;

      const cuenta = await this.usuarios.buscarActiva(token.usuarioId, tx);
      if (!cuenta) {
        await this.refreshTokens.revocar(token.id, tx);
        return null;
      }
      const nueva = await this.emitirSesion(cuenta, tx);
      await this.refreshTokens.rotar(token.id, nueva.refreshTokenId, tx);
      return nueva;
    });
    // Se lanza después del commit: adentro de la transacción, el rollback desharía la revocación por reuso.
    if (!sesion) throw sesionInvalida();
    return sesion;
  }

  async logout(refreshToken: string | null): Promise<void> {
    if (refreshToken) await this.refreshTokens.revocarPorHash(hashRefreshToken(refreshToken));
  }

  /** Alta web de un cliente: usuario + cliente en una transacción, y deja la sesión iniciada. */
  async registro(datos: Registro): Promise<SesionEmitida> {
    try {
      return await this.db.transaction(async (tx) => {
        const emailOcupado = await this.usuarios.existeEmail(datos.email, tx);
        if (
          emailOcupado ||
          (await this.clientesVehiculos.existeClienteConDocumento('DNI', datos.nroDocumento, tx))
        ) {
          throw registroRechazado();
        }
        const cuenta = await this.usuarios.crearCuenta(
          { email: datos.email, password: datos.password, rol: 'CLIENTE' },
          tx,
        );
        await this.clientesVehiculos.crearCliente(
          {
            usuarioId: cuenta.id,
            nombre: datos.nombre,
            apellido: datos.apellido,
            tipoDocumento: 'DNI',
            nroDocumento: datos.nroDocumento,
            telefono: datos.telefono,
            email: datos.email,
          },
          tx,
        );
        await this.usuarios.registrarIngreso(cuenta.id, tx);
        return this.emitirSesion(cuenta, tx);
      });
    } catch (error) {
      // Dos registros simultáneos con el mismo email o DNI: el segundo choca con el UNIQUE. El 409 DUPLICADO
      // del errorHandler traería el nombre del constraint y revelaría cuál de los dos datos ya existe.
      if (datosErrorPostgres(error).code === '23505') throw registroRechazado();
      throw error;
    }
  }

  /** Datos frescos de la sesión: el rol o el perfil pudieron cambiar desde que se firmó el token. */
  async me(actor: Actor): Promise<UsuarioSesion> {
    const cuenta = await this.usuarios.buscarActiva(actor.usuarioId);
    if (!cuenta) throw sesionInvalida();
    return (await this.perfil(cuenta, this.db)).usuario;
  }

  /** Cambia la contraseña y cierra las demás sesiones del usuario; la sesión desde la que se pide sigue. */
  async cambiarPassword(
    actor: Actor,
    actual: string,
    nueva: string,
    refreshActual: string | null,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      if (!(await this.usuarios.cambiarPassword(actor.usuarioId, actual, nueva, tx))) {
        throw passwordActualIncorrecta();
      }
      const sesionActual = refreshActual
        ? await this.refreshTokens.buscarIdVigentePorHash(hashRefreshToken(refreshActual), tx)
        : null;
      await this.refreshTokens.revocarTodasDelUsuario(actor.usuarioId, sesionActual, tx);
    });
  }

  private async emitirSesion(
    cuenta: Cuenta,
    ex: DbExecutor,
  ): Promise<SesionEmitida & { refreshTokenId: number }> {
    const { actor, usuario } = await this.perfil(cuenta, ex);
    const refreshToken = generarRefreshToken();
    const refreshTokenId = await this.refreshTokens.crear(
      { usuarioId: cuenta.id, tokenHash: hashRefreshToken(refreshToken), dias: this.diasRefresh },
      ex,
    );
    return { accessToken: await this.accessTokens.firmar(actor), refreshToken, refreshTokenId, usuario };
  }

  /** Arma el actor con el perfil de su rol. Si falta, se violó S7 (docs/03 §5.2): es un error interno. */
  private async perfil(cuenta: Cuenta, ex: DbExecutor): Promise<{ actor: Actor; usuario: UsuarioSesion }> {
    const base = { id: cuenta.id, email: cuenta.email, rol: cuenta.rol };
    if (cuenta.rol === 'CLIENTE') {
      const cliente = await this.clientesVehiculos.perfilPorUsuario(cuenta.id, ex);
      if (!cliente) throw new Error(`S7: el usuario ${cuenta.id} es CLIENTE y no tiene cliente.`);
      return {
        actor: { usuarioId: cuenta.id, rol: 'CLIENTE', clienteId: cliente.clienteId },
        usuario: {
          ...base,
          nombre: cliente.nombre,
          apellido: cliente.apellido,
          clienteId: cliente.clienteId,
          empleadoId: null,
        },
      };
    }
    const empleado = await this.usuarios.perfilEmpleado(cuenta.id, ex);
    if (!empleado) throw new Error(`S7: el usuario ${cuenta.id} es ${cuenta.rol} y no tiene empleado.`);
    return {
      actor: { usuarioId: cuenta.id, rol: cuenta.rol, empleadoId: empleado.empleadoId },
      usuario: {
        ...base,
        nombre: empleado.nombre,
        apellido: empleado.apellido,
        clienteId: null,
        empleadoId: empleado.empleadoId,
      },
    };
  }
}
