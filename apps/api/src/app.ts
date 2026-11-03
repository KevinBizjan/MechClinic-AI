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

/** Arma Express en el orden de docs/02 §7.1. No importa `db/client`: todo llega por el contenedor. */
export function crearApp(contenedor: Contenedor): Express {
  const app = express();
  // Detrás de Caddy, en la red privada de Docker: así req.ip es la IP real del cliente (rate limit, logs).
  app.set('trust proxy', 'loopback, uniquelocal');

  app.use(helmet());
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

  app.use(rutaNoEncontrada);
  app.use(errorHandler);
  return app;
}
