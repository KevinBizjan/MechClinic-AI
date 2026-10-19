import type { Logger } from 'pino';
import type { Env } from './config/env';
import { db, verificarBase } from './db/client';
import { AgendaService } from './modules/agenda/agenda.service';
import { BloqueosController } from './modules/agenda/bloqueos.controller';
import { BloqueosRepository } from './modules/agenda/bloqueos.repository';
import { DisponibilidadController } from './modules/agenda/disponibilidad.controller';
import { HorariosHabilesController } from './modules/agenda/horarios-habiles.controller';
import { HorariosHabilesRepository } from './modules/agenda/horarios-habiles.repository';
import { PuestosController } from './modules/agenda/puestos.controller';
import { PuestosRepository } from './modules/agenda/puestos.repository';
import { TurnosController } from './modules/agenda/turnos.controller';
import { TurnosRepository } from './modules/agenda/turnos.repository';
import { AccessTokens } from './modules/auth/access-tokens';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { RefreshTokensRepository } from './modules/auth/refresh-tokens.repository';
import { SesionesService } from './modules/auth/sesiones.service';
import { CatalogoService } from './modules/catalogo/catalogo.service';
import { ConfiguracionController } from './modules/catalogo/configuracion.controller';
import { ConfiguracionRepository } from './modules/catalogo/configuracion.repository';
import { SubsistemasController } from './modules/catalogo/subsistemas.controller';
import { SubsistemasRepository } from './modules/catalogo/subsistemas.repository';
import { ClientesController } from './modules/clientes-vehiculos/clientes.controller';
import { ClientesRepository } from './modules/clientes-vehiculos/clientes.repository';
import { ClientesVehiculosService } from './modules/clientes-vehiculos/clientes-vehiculos.service';
import { TitularidadesRepository } from './modules/clientes-vehiculos/titularidades.repository';
import { VehiculosController } from './modules/clientes-vehiculos/vehiculos.controller';
import { VehiculosRepository } from './modules/clientes-vehiculos/vehiculos.repository';
import { UsuariosController } from './modules/usuarios/usuarios.controller';
import { UsuariosRepository } from './modules/usuarios/usuarios.repository';
import { UsuariosService } from './modules/usuarios/usuarios.service';
import { crearAuthenticate } from './shared/http/autenticacion';

/**
 * Composition root (docs/02 §6): instancia a mano repositorios y servicios y los inyecta por constructor.
 * Es el único archivo de la API que importa `db/client`; `app.ts` recibe todo desde acá. `reloj` existe para
 * que los tests fijen el "ahora" de la agenda; en producción es el del sistema.
 */
export function crearContenedor({ env, logger, reloj }: { env: Env; logger: Logger; reloj?: () => Date }) {
  const refreshTokens = new RefreshTokensRepository(db);
  // usuarios recibe el cierre de sesiones de auth por interfaz: auth depende de usuarios, no al revés.
  const usuariosService = new UsuariosService(
    db,
    new UsuariosRepository(db),
    new SesionesService(refreshTokens),
  );
  const clientesVehiculosService = new ClientesVehiculosService(
    db,
    new ClientesRepository(db),
    usuariosService,
    new VehiculosRepository(db),
    new TitularidadesRepository(db),
  );

  const catalogoService = new CatalogoService(
    db,
    new ConfiguracionRepository(db),
    new SubsistemasRepository(db),
  );
  const agendaService = new AgendaService(
    db,
    new PuestosRepository(db),
    new HorariosHabilesRepository(db),
    new BloqueosRepository(db),
    new TurnosRepository(db),
    catalogoService,
    clientesVehiculosService,
    reloj,
  );

  const accessTokens = new AccessTokens(env.JWT_ACCESS_SECRET, env.JWT_ACCESS_TTL);
  const authService = new AuthService(
    db,
    usuariosService,
    clientesVehiculosService,
    refreshTokens,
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
    catalogoService,
    agendaService,
    authService,
    authController,
    usuariosController: new UsuariosController(usuariosService),
    clientesController: new ClientesController(clientesVehiculosService),
    vehiculosController: new VehiculosController(clientesVehiculosService),
    configuracionController: new ConfiguracionController(catalogoService),
    subsistemasController: new SubsistemasController(catalogoService),
    puestosController: new PuestosController(agendaService),
    horariosHabilesController: new HorariosHabilesController(agendaService),
    bloqueosController: new BloqueosController(agendaService),
    disponibilidadController: new DisponibilidadController(agendaService),
    turnosController: new TurnosController(agendaService),
  };
}

export type Contenedor = ReturnType<typeof crearContenedor>;
