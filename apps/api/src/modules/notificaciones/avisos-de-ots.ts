import type { Logger } from 'pino';
import type { EventBus, EventoDe } from '../../shared/events';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type { ClientesVehiculosService } from '../clientes-vehiculos/clientes-vehiculos.service';
import type { OrdenesTrabajoService } from '../ordenes-trabajo/ordenes-trabajo.service';
import type { PresupuestosService } from '../presupuestos/presupuestos.service';
import {
  type Aviso,
  avisoDePresupuestoListo,
  avisoDeVehiculoListo,
  type DatosDeOt,
  textoDeCorreo,
} from './domain/mensajes-de-ot';
import type { Mailer } from './mailer';
import type { NotificacionesService } from './notificaciones.service';

interface Dependencias {
  ordenesTrabajo: OrdenesTrabajoService;
  presupuestos: PresupuestosService;
  clientesVehiculos: ClientesVehiculosService;
  catalogo: CatalogoService;
  notificaciones: NotificacionesService;
  mailer: Mailer;
  /** Origen de los vínculos que llevan los correos. */
  appUrl: string;
  logger: Logger;
}

/**
 * Suscriptores del Observer para presupuestos y OTs (docs/plan/M5-ordenes-presupuestos.md, hito M5): emitir un
 * presupuesto avisa al cliente que lo tiene para revisar; finalizar la OT avisa que el vehículo está listo.
 * Igual que `AvisosDeTurnos`: notificación in-app más correo, cada canal falla por su cuenta.
 */
export class AvisosDeOts {
  constructor(private readonly deps: Dependencias) {}

  registrar(bus: EventBus): void {
    bus.suscribir('presupuesto.emitido', (evento) => this.avisarPresupuestoListo(evento));
    bus.suscribir('ot.estado_cambiado', (evento) => {
      // El `return` es necesario: sin él, el bus no espera la promesa (queda huérfana) y `vaciar()` no la detecta.
      if (evento.hacia === 'FINALIZADO') return this.avisarVehiculoListo(evento.otId);
    });
  }

  private async avisarPresupuestoListo(evento: EventoDe<'presupuesto.emitido'>): Promise<void> {
    const [ot, detalle] = await Promise.all([
      this.deps.ordenesTrabajo.detalleBasico(evento.otId),
      this.deps.presupuestos.obtenerDetalle(evento.presupuestoId),
    ]);
    const aviso = avisoDePresupuestoListo(datosDe(ot), evento.presupuestoId, detalle.totales.totalGeneral);
    await this.entregar(ot.cliente.id, 'presupuesto.emitido', aviso);
  }

  private async avisarVehiculoListo(otId: number): Promise<void> {
    const ot = await this.deps.ordenesTrabajo.detalleBasico(otId);
    const aviso = avisoDeVehiculoListo(datosDe(ot));
    await this.entregar(ot.cliente.id, 'ot.finalizado', aviso);
  }

  /** Notificación in-app (sólo si hay cuenta) y correo (sólo si hay dirección); los fallos se loguean sin datos personales. */
  private async entregar(clienteId: number, tipo: string, aviso: Aviso): Promise<void> {
    const contacto = await this.deps.clientesVehiculos.contactoDeCliente(clienteId);
    if (!contacto) return;

    if (contacto.usuarioId !== null) {
      try {
        await this.deps.notificaciones.crear(contacto.usuarioId, {
          tipo,
          titulo: aviso.titulo,
          cuerpo: aviso.cuerpo,
          ruta: aviso.ruta,
        });
      } catch (error) {
        this.deps.logger.error({ err: error, evento: tipo }, 'No se pudo guardar la notificación');
      }
    }

    if (contacto.email !== null) {
      try {
        const { nombreTaller } = await this.deps.catalogo.obtenerConfiguracion();
        await this.deps.mailer.enviar({
          para: contacto.email,
          asunto: aviso.titulo,
          texto: textoDeCorreo(aviso, this.deps.appUrl, nombreTaller),
        });
      } catch (error) {
        this.deps.logger.error({ err: error, evento: tipo }, 'No se pudo enviar el correo');
      }
    }
  }
}

const datosDe = (ot: { ot: { id: number }; vehiculo: DatosDeOt['vehiculo'] }): DatosDeOt => ({
  vehiculo: ot.vehiculo,
  otId: ot.ot.id,
});
