import type { Logger } from 'pino';
import type { Env } from './config/env';
import { db, verificarBase } from './db/client';
import { AccessTokens } from './modules/auth/access-tokens';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { RefreshTokensRepository } from './modules/auth/refresh-tokens.repository';
import { ClientesRepository } from './modules/clientes-vehiculos/clientes.repository';
import { ClientesVehiculosService } from './modules/clientes-vehiculos/clientes-vehiculos.service';
import { UsuariosRepository } from './modules/usuarios/usuarios.repository';
import { UsuariosService } from './modules/usuarios/usuarios.service';
import { crearAuthenticate } from './shared/http/autenticacion';

/**
 * Composition root (docs/02 §6): instancia a mano repositorios y servicios y los inyecta por constructor.
 * Es el único archivo de la API que importa `db/client`; `app.ts` recibe todo desde acá.
 */
export function crearContenedor({ env, logger }: { env: Env; logger: Logger }) {
  const usuariosService = new UsuariosService(db, new UsuariosRepository(db));
  const clientesVehiculosService = new ClientesVehiculosService(db, new ClientesRepository(db));

  const accessTokens = new AccessTokens(env.JWT_ACCESS_SECRET, env.JWT_ACCESS_TTL);
  const authService = new AuthService(
    db,
    usuariosService,
    clientesVehiculosService,
    new RefreshTokensRepository(db),
    accessTokens,
    env.REFRESH_TTL_DAYS,
    logger,
  );
  const authController = new AuthController(authService, {
    segura: env.NODE_ENV === 'production',
    dias: env.REFRESH_TTL_DAYS,
  });

  return {
    logger,
    verificarBase,
    accessTokens,
    authenticate: crearAuthenticate(accessTokens),
    usuariosService,
    clientesVehiculosService,
    authService,
    authController,
  };
}

export type Contenedor = ReturnType<typeof crearContenedor>;
