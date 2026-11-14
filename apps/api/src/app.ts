import { join } from 'node:path';
import express, { type Express, Router } from 'express';
import helmet from 'helmet';
import type { Contenedor } from './container';
import { crearRutasBloqueos } from './modules/agenda/bloqueos.routes';
import { crearRutasDisponibilidad } from './modules/agenda/disponibilidad.routes';
import { crearRutasHorariosHabiles } from './modules/agenda/horarios-habiles.routes';
import { crearRutasPuestos } from './modules/agenda/puestos.routes';
import { crearRutasTurnos } from './modules/agenda/turnos.routes';
import { crearRutasConsulta } from './modules/asistente-ia/consulta/consulta.routes';
import { crearRutasTriaje } from './modules/asistente-ia/triaje/triaje.routes';
import { crearRutasAuth } from './modules/auth/auth.routes';
import { crearRutasConfiguracion } from './modules/catalogo/configuracion.routes';
import { crearRutasIntervalos } from './modules/catalogo/intervalos.routes';
import { crearRutasRepuestos } from './modules/catalogo/repuestos.routes';
import { crearRutasSubsistemas } from './modules/catalogo/subsistemas.routes';
import { crearRutasClientes } from './modules/clientes-vehiculos/clientes.routes';
import { crearRutasVehiculos } from './modules/clientes-vehiculos/vehiculos.routes';
import { crearRutasHistorial } from './modules/historial/historial.routes';
import { crearRutasNotificaciones } from './modules/notificaciones/notificaciones.routes';
import { crearRutasOrdenesTrabajo } from './modules/ordenes-trabajo/ordenes-trabajo.routes';
import { crearRutasPresupuestos } from './modules/presupuestos/presupuestos.routes';
import { crearRutasUsuarios } from './modules/usuarios/usuarios.routes';
import { errorHandler, rutaNoEncontrada } from './shared/http/error-handler';
import { limiteGeneral } from './shared/http/rate-limit';
import { crearRutasSalud } from './shared/http/salud';
import { crearLoggerHttp } from './shared/logger';

export interface OpcionesApp {
  /**
   * Sólo para un deploy de un único servicio sin Caddy (p. ej. Render free tier, sin VPS ni dominio propio):
   * la API sirve también el build de la SPA, en el mismo origen (sin CORS, misma cookie SameSite=Strict que
   * en docs/02 §13). En el deploy normal (Caddy + VPS, `infra/docker-compose.prod.yml`) esto queda `undefined`
   * y la API nunca sirve HTML, igual que hasta ahora.
   */
  webDistDir?: string;
  /** Origen del bucket de adjuntos para el `img-src` de la CSP (mismo valor que usa Caddy, docs/02 §8). */
  origenAlmacenamiento?: string;
}

/** Arma Express en el orden de docs/02 §7.1. No importa `db/client`: todo llega por el contenedor. */
export function crearApp(contenedor: Contenedor, opciones: OpcionesApp = {}): Express {
  const app = express();
  // Detrás de Caddy o del proxy de la plataforma (Render), en una red privada: así req.ip es la IP real del
  // cliente (rate limit, logs), no la del proxy.
  app.set('trust proxy', 'loopback, uniquelocal');

  // Mismos headers que infra/Caddyfile (docs/02 §8): ahí donde Caddy es el borde, esto es redundante e
  // inofensivo (gobierna respuestas JSON, que un CSP no alcanza); donde la API sirve la SPA (webDistDir), es
  // lo único que la protege.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: [
            "'self'",
            'data:',
            'blob:',
            ...(opciones.origenAlmacenamiento ? [opciones.origenAlmacenamiento] : []),
          ],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          objectSrc: ["'none'"],
        },
      },
      hsts: { maxAge: 31_536_000, includeSubDomains: true },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use((_req, res, next) => {
    // No es parte de los defaults de helmet; Caddy lo pone aparte (infra/Caddyfile) por lo mismo: las fotos
    // del historial se suben desde la cámara del celular (M6).
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });
  app.use(crearLoggerHttp(contenedor.logger));
  // Antes del límite general: los healthchecks de Docker no consumen cupo.
  app.use('/api', crearRutasSalud(contenedor.verificarBase));
  app.use(limiteGeneral());
  app.use(express.json({ limit: '100kb' }));

  const v1 = Router();
  v1.use('/auth', crearRutasAuth(contenedor.authController, contenedor.authenticate));
  v1.use('/usuarios', crearRutasUsuarios(contenedor.usuariosController, contenedor.authenticate));
  v1.use('/clientes', crearRutasClientes(contenedor.clientesController, contenedor.authenticate));
  // Antes que el router de vehículos: ése termina en un requireRole('ADMIN') que bloquearía las rutas de historial.
  v1.use('/vehiculos', crearRutasHistorial(contenedor.historialController, contenedor.authenticate));
  v1.use('/vehiculos', crearRutasVehiculos(contenedor.vehiculosController, contenedor.authenticate));
  v1.use(
    '/configuracion',
    crearRutasConfiguracion(contenedor.configuracionController, contenedor.authenticate),
  );
  v1.use('/puestos', crearRutasPuestos(contenedor.puestosController, contenedor.authenticate));
  v1.use(
    '/horarios-habiles',
    crearRutasHorariosHabiles(contenedor.horariosHabilesController, contenedor.authenticate),
  );
  v1.use('/bloqueos', crearRutasBloqueos(contenedor.bloqueosController, contenedor.authenticate));
  v1.use('/subsistemas', crearRutasSubsistemas(contenedor.subsistemasController, contenedor.authenticate));
  v1.use('/repuestos', crearRutasRepuestos(contenedor.repuestosController, contenedor.authenticate));
  v1.use(
    '/intervalos-mantenimiento',
    crearRutasIntervalos(contenedor.intervalosController, contenedor.authenticate),
  );
  v1.use(
    '/disponibilidad',
    crearRutasDisponibilidad(contenedor.disponibilidadController, contenedor.authenticate),
  );
  v1.use('/turnos', crearRutasTurnos(contenedor.turnosController, contenedor.authenticate));
  v1.use(
    '/notificaciones',
    crearRutasNotificaciones(contenedor.notificacionesController, contenedor.authenticate),
  );
  v1.use(
    '/ordenes-trabajo',
    crearRutasOrdenesTrabajo(
      contenedor.ordenesTrabajoController,
      contenedor.otItemsController,
      contenedor.authenticate,
    ),
  );
  v1.use('/presupuestos', crearRutasPresupuestos(contenedor.presupuestosController, contenedor.authenticate));
  v1.use('/triaje/conversaciones', crearRutasTriaje(contenedor.triajeController, contenedor.authenticate));
  v1.use('/asistente/consultas', crearRutasConsulta(contenedor.consultaController, contenedor.authenticate));
  app.use('/api/v1', v1);

  if (opciones.webDistDir) {
    const dist = opciones.webDistDir;
    // Los assets de Vite llevan hash en el nombre: cachean para siempre (igual que @assets en el Caddyfile).
    app.use('/assets', express.static(join(dist, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(express.static(dist, { index: false }));
    // Fallback de la SPA: cualquier ruta que no sea /api/* ni un archivo real devuelve el index.html (las
    // rutas las resuelve el router del lado del cliente), sin cachear para que un deploy se vea enseguida.
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(join(dist, 'index.html'));
    });
  }

  app.use(rutaNoEncontrada);
  app.use(errorHandler);
  return app;
}
