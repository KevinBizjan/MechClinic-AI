import { GoogleGenAI } from '@google/genai';
import type { Logger } from 'pino';
import type { Env } from './config/env';
import { db, verificarBase } from './db/client';
import { crearTareas } from './jobs/tareas';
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
import { AgenteConsultaFacade } from './modules/asistente-ia/consulta/agente-consulta.facade';
import { ConsultaController } from './modules/asistente-ia/consulta/consulta.controller';
import {
  FIXTURES_CONSULTA_INTENCION,
  FIXTURES_CONSULTA_REDACCION,
  respuestaConsultaIntencionPorDefecto,
  respuestaConsultaRedaccionPorDefecto,
} from './modules/asistente-ia/consulta/fixtures-consulta';
import { ConversacionesRepository } from './modules/asistente-ia/conversaciones.repository';
import { ConversacionesService } from './modules/asistente-ia/conversaciones.service';
import { FakeLlmClient } from './modules/asistente-ia/llm/fake-llm-client';
import { GeminiLlmClient } from './modules/asistente-ia/llm/gemini-llm-client';
import type { LlmClient } from './modules/asistente-ia/llm/llm-client';
import { MensajesIaRepository } from './modules/asistente-ia/mensajes-ia.repository';
import { AgenteTriajeFacade } from './modules/asistente-ia/triaje/agente-triaje.facade';
import { FIXTURES_TRIAJE, respuestaTriajePorDefecto } from './modules/asistente-ia/triaje/fixtures-triaje';
import { TriajeController } from './modules/asistente-ia/triaje/triaje.controller';
import { TriajesRepository } from './modules/asistente-ia/triaje/triajes.repository';
import { AccessTokens } from './modules/auth/access-tokens';
import { AuthController } from './modules/auth/auth.controller';
import { AuthService } from './modules/auth/auth.service';
import { RefreshTokensRepository } from './modules/auth/refresh-tokens.repository';
import { SesionesService } from './modules/auth/sesiones.service';
import { CatalogoService } from './modules/catalogo/catalogo.service';
import { ConfiguracionController } from './modules/catalogo/configuracion.controller';
import { ConfiguracionRepository } from './modules/catalogo/configuracion.repository';
import { IntervalosController } from './modules/catalogo/intervalos.controller';
import { IntervalosRepository } from './modules/catalogo/intervalos.repository';
import { RepuestosController } from './modules/catalogo/repuestos.controller';
import { RepuestosRepository } from './modules/catalogo/repuestos.repository';
import { SubsistemasController } from './modules/catalogo/subsistemas.controller';
import { SubsistemasRepository } from './modules/catalogo/subsistemas.repository';
import { ClientesController } from './modules/clientes-vehiculos/clientes.controller';
import { ClientesRepository } from './modules/clientes-vehiculos/clientes.repository';
import { ClientesVehiculosService } from './modules/clientes-vehiculos/clientes-vehiculos.service';
import { TitularidadesRepository } from './modules/clientes-vehiculos/titularidades.repository';
import { VehiculosController } from './modules/clientes-vehiculos/vehiculos.controller';
import { VehiculosRepository } from './modules/clientes-vehiculos/vehiculos.repository';
import { HistorialController } from './modules/historial/historial.controller';
import { HistorialService } from './modules/historial/historial.service';
import { AvisosDeOts } from './modules/notificaciones/avisos-de-ots';
import { AvisosDeTriaje } from './modules/notificaciones/avisos-de-triaje';
import { AvisosDeTurnos } from './modules/notificaciones/avisos-de-turnos';
import { type Mailer, NodemailerMailer } from './modules/notificaciones/mailer';
import { NotificacionesController } from './modules/notificaciones/notificaciones.controller';
import { NotificacionesRepository } from './modules/notificaciones/notificaciones.repository';
import { NotificacionesService } from './modules/notificaciones/notificaciones.service';
import { OrdenesTrabajoController } from './modules/ordenes-trabajo/ordenes-trabajo.controller';
import { OrdenesTrabajoRepository } from './modules/ordenes-trabajo/ordenes-trabajo.repository';
import { OrdenesTrabajoService } from './modules/ordenes-trabajo/ordenes-trabajo.service';
import { OtAdjuntosRepository } from './modules/ordenes-trabajo/ot-adjuntos.repository';
import { OtInspeccionesRepository } from './modules/ordenes-trabajo/ot-inspecciones.repository';
import { OtItemsController } from './modules/ordenes-trabajo/ot-items.controller';
import { OtItemsRepository } from './modules/ordenes-trabajo/ot-items.repository';
import { OtItemsService } from './modules/ordenes-trabajo/ot-items.service';
import { OtNotasCorreccionRepository } from './modules/ordenes-trabajo/ot-notas-correccion.repository';
import { ItemsPresupuestoRepository } from './modules/presupuestos/items.repository';
import { PresupuestosController } from './modules/presupuestos/presupuestos.controller';
import { PresupuestosRepository } from './modules/presupuestos/presupuestos.repository';
import { PresupuestosService } from './modules/presupuestos/presupuestos.service';
import { RenglonesRepository } from './modules/presupuestos/renglones.repository';
import { ReportesService } from './modules/reportes/reportes.service';
import { UsuariosController } from './modules/usuarios/usuarios.controller';
import { UsuariosRepository } from './modules/usuarios/usuarios.repository';
import { UsuariosService } from './modules/usuarios/usuarios.service';
import { EventBus } from './shared/events';
import { crearAuthenticate } from './shared/http/autenticacion';
import { MemoryStorageClient, S3StorageClient, type StorageClient } from './shared/storage';

/**
 * Gemini en producción/staging, fixtures en dev y en CI (`LLM_PROVIDER`, docs/04 §3; M7-P2). El triaje y las
 * dos llamadas de la consulta (ADR-018) comparten el mismo adaptador real: un único Gemini sirve para los
 * tres, porque lo único que cambia entre ellos es el prompt. Con fixtures, cada uno necesita las suyas,
 * porque `FakeLlmClient` elige la respuesta mirando el texto del cliente, no el prompt (docs/plan/M8).
 */
function crearClienteLlm(env: Env): {
  triaje: LlmClient;
  consultaIntencion: LlmClient;
  consultaRedaccion: LlmClient;
  modeloLlm: string;
} {
  if (env.LLM_PROVIDER === 'fake') {
    return {
      triaje: new FakeLlmClient(FIXTURES_TRIAJE, respuestaTriajePorDefecto),
      consultaIntencion: new FakeLlmClient(FIXTURES_CONSULTA_INTENCION, respuestaConsultaIntencionPorDefecto),
      consultaRedaccion: new FakeLlmClient(FIXTURES_CONSULTA_REDACCION, respuestaConsultaRedaccionPorDefecto),
      modeloLlm: 'fake',
    };
  }
  if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) {
    throw new Error('LLM_PROVIDER=gemini necesita GEMINI_API_KEY y GEMINI_MODEL en el .env.');
  }
  const gemini = new GeminiLlmClient(new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }), env.GEMINI_MODEL);
  return {
    triaje: gemini,
    consultaIntencion: gemini,
    consultaRedaccion: gemini,
    modeloLlm: env.GEMINI_MODEL,
  };
}

/**
 * S3 (RustFS en dev y CI, Supabase Storage en prod) cuando están las cinco variables `S3_*`; sin ninguna, en memoria
 * (sólo fuera de production: `env` ya las exige allá). Con algunas sí y otras no, falla: es una configuración rota.
 */
function crearAlmacenamiento(env: Env, logger: Logger): StorageClient {
  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY } = env;
  const definidas = [S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY].filter(Boolean).length;
  if (definidas === 0) {
    logger.warn('Sin variables S3_*: los adjuntos se guardan en memoria y se pierden al reiniciar la API.');
    return new MemoryStorageClient();
  }
  if (!S3_ENDPOINT || !S3_REGION || !S3_BUCKET || !S3_ACCESS_KEY || !S3_SECRET_KEY) {
    throw new Error(
      'El almacenamiento necesita S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY y S3_SECRET_KEY juntas.',
    );
  }
  return new S3StorageClient({
    endpoint: S3_ENDPOINT,
    region: S3_REGION,
    bucket: S3_BUCKET,
    accessKey: S3_ACCESS_KEY,
    secretKey: S3_SECRET_KEY,
  });
}

/**
 * Composition root (docs/02 §6): instancia a mano repositorios y servicios y los inyecta por constructor.
 * Es el único archivo de la API que importa `db/client`; `app.ts` recibe todo desde acá. `reloj` y `mailer` existen
 * para que los tests fijen el "ahora" de la agenda y no necesiten un servidor SMTP; en producción son el reloj del
 * sistema y Nodemailer. `storage` hace lo mismo con el bucket de adjuntos.
 */
export function crearContenedor({
  env,
  logger,
  reloj,
  mailer,
  storage,
}: {
  env: Env;
  logger: Logger;
  reloj?: () => Date;
  mailer?: Mailer;
  storage?: StorageClient;
}) {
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
    new RepuestosRepository(db),
    new IntervalosRepository(db),
  );
  const eventos = new EventBus(logger);
  const agendaService = new AgendaService(
    db,
    new PuestosRepository(db),
    new HorariosHabilesRepository(db),
    new BloqueosRepository(db),
    new TurnosRepository(db),
    catalogoService,
    clientesVehiculosService,
    eventos,
    reloj,
  );

  const notificacionesService = new NotificacionesService(new NotificacionesRepository(db));
  const elMailer = mailer ?? new NodemailerMailer(env.SMTP_URL, env.MAIL_FROM);
  new AvisosDeTurnos({
    agenda: agendaService,
    catalogo: catalogoService,
    clientesVehiculos: clientesVehiculosService,
    usuarios: usuariosService,
    notificaciones: notificacionesService,
    mailer: elMailer,
    appUrl: env.APP_URL,
    logger,
  }).registrar(eventos);

  const presupuestosService = new PresupuestosService(
    db,
    new PresupuestosRepository(db),
    new RenglonesRepository(db),
    new ItemsPresupuestoRepository(db),
    catalogoService,
    eventos,
    reloj,
  );
  const ordenesRepository = new OrdenesTrabajoRepository(db);
  const otItemsRepository = new OtItemsRepository(db);
  const ordenesTrabajoService = new OrdenesTrabajoService(
    db,
    ordenesRepository,
    new OtInspeccionesRepository(db),
    otItemsRepository,
    clientesVehiculosService,
    agendaService,
    presupuestosService,
    eventos,
    reloj,
  );
  new AvisosDeOts({
    ordenesTrabajo: ordenesTrabajoService,
    presupuestos: presupuestosService,
    clientesVehiculos: clientesVehiculosService,
    catalogo: catalogoService,
    notificaciones: notificacionesService,
    mailer: elMailer,
    appUrl: env.APP_URL,
    logger,
  }).registrar(eventos);

  const elReloj = reloj ?? (() => new Date());
  const otItemsService = new OtItemsService(
    db,
    ordenesRepository,
    otItemsRepository,
    new OtAdjuntosRepository(db),
    new OtNotasCorreccionRepository(db),
    storage ?? crearAlmacenamiento(env, logger),
    clientesVehiculosService,
    catalogoService,
    elReloj,
  );
  const historialService = new HistorialService(
    otItemsService,
    clientesVehiculosService,
    catalogoService,
    elReloj,
  );
  const reportesService = new ReportesService(
    ordenesTrabajoService,
    presupuestosService,
    catalogoService,
    historialService,
  );
  const conversacionesRepository = new ConversacionesRepository(db);
  const conversacionesService = new ConversacionesService(conversacionesRepository, reloj);

  const { triaje: llmClient, consultaIntencion, consultaRedaccion, modeloLlm } = crearClienteLlm(env);
  const agenteTriajeFacade = new AgenteTriajeFacade({
    db,
    conversaciones: conversacionesRepository,
    mensajes: new MensajesIaRepository(db),
    triajes: new TriajesRepository(db),
    clientesVehiculos: clientesVehiculosService,
    catalogo: catalogoService,
    agenda: agendaService,
    llm: llmClient,
    modeloLlm,
    eventos,
    logger,
    reloj: elReloj,
  });
  new AvisosDeTriaje({ usuarios: usuariosService, notificaciones: notificacionesService, logger }).registrar(
    eventos,
  );
  const agenteConsultaFacade = new AgenteConsultaFacade({
    db,
    conversaciones: conversacionesRepository,
    mensajes: new MensajesIaRepository(db),
    clientesVehiculos: clientesVehiculosService,
    catalogo: catalogoService,
    historial: historialService,
    llmIntencion: consultaIntencion,
    llmRedaccion: consultaRedaccion,
    modeloLlm,
    logger,
    reloj: elReloj,
  });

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
    historialService,
    eventos,
    tareas: crearTareas({
      agenda: agendaService,
      presupuestos: presupuestosService,
      conversaciones: conversacionesService,
    }),
    authService,
    authController,
    usuariosController: new UsuariosController(usuariosService),
    clientesController: new ClientesController(clientesVehiculosService),
    vehiculosController: new VehiculosController(clientesVehiculosService),
    configuracionController: new ConfiguracionController(catalogoService),
    subsistemasController: new SubsistemasController(catalogoService),
    repuestosController: new RepuestosController(catalogoService),
    intervalosController: new IntervalosController(catalogoService),
    puestosController: new PuestosController(agendaService),
    horariosHabilesController: new HorariosHabilesController(agendaService),
    bloqueosController: new BloqueosController(agendaService),
    disponibilidadController: new DisponibilidadController(agendaService),
    turnosController: new TurnosController(agendaService),
    notificacionesController: new NotificacionesController(notificacionesService),
    ordenesTrabajoController: new OrdenesTrabajoController(ordenesTrabajoService, reportesService),
    otItemsController: new OtItemsController(otItemsService),
    historialController: new HistorialController(historialService, reportesService),
    presupuestosController: new PresupuestosController(
      presupuestosService,
      ordenesTrabajoService,
      reportesService,
    ),
    triajeController: new TriajeController(agenteTriajeFacade),
    consultaController: new ConsultaController(agenteConsultaFacade),
  };
}

export type Contenedor = ReturnType<typeof crearContenedor>;
