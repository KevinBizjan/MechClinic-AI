import type { Logger } from 'pino';
import type { EventBus, EventoDe } from '../../shared/events';
import type { AgendaService, TurnoDetallado } from '../agenda/agenda.service';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type { ClientesVehiculosService } from '../clientes-vehiculos/clientes-vehiculos.service';
import type { UsuariosService } from '../usuarios/usuarios.service';
import {
  type Aviso,
  avisoDePreReserva,
  avisoDeTurnoCancelado,
  avisoDeTurnoConfirmado,
  avisoDeTurnoReprogramado,
  type DatosDeTurno,
  textoDeCorreo,
} from './domain/mensajes-de-turno';
import type { Mailer } from './mailer';
import type { NotificacionesService } from './notificaciones.service';

interface Dependencias {
  agenda: AgendaService;
  catalogo: CatalogoService;
  clientesVehiculos: ClientesVehiculosService;
  usuarios: UsuariosService;
  notificaciones: NotificacionesService;
  mailer: Mailer;
  /** Origen de los vínculos que llevan los correos. */
  appUrl: string;
  logger: Logger;
}

type EventoParaElCliente = EventoDe<'turno.confirmado' | 'turno.cancelado' | 'turno.reprogramado'>;

/**
 * Suscriptores del Observer para los turnos (docs/02 §9.3, RF4): una pre-reserva avisa a los ADMIN; confirmar,
 * cancelar y reprogramar avisan al cliente. Cada aviso es una notificación in-app más un correo, y cada canal
 * falla por su cuenta: que no llegue el correo no impide la notificación, ni al revés.
 */
export class AvisosDeTurnos {
  constructor(private readonly deps: Dependencias) {}

  registrar(bus: EventBus): void {
    bus.suscribir('turno.prereservado', (evento) => this.avisarALosAdmins(evento));
    bus.suscribir('turno.confirmado', (evento) => this.avisarAlCliente(evento));
    bus.suscribir('turno.cancelado', (evento) => this.avisarAlCliente(evento));
    bus.suscribir('turno.reprogramado', (evento) => this.avisarAlCliente(evento));
  }

  private async avisarALosAdmins(evento: EventoDe<'turno.prereservado'>): Promise<void> {
    const { turno, zona, nombreTaller } = await this.contexto(evento.turnoId);
    const aviso = avisoDePreReserva(datosDe(turno, zona), evento.severidad);

    for (const admin of await this.deps.usuarios.listarAdminsActivos()) {
      await this.entregar({
        tipo: evento.tipo,
        usuarioId: admin.id,
        email: admin.email,
        aviso,
        nombreTaller,
      });
    }
  }

  private async avisarAlCliente(evento: EventoParaElCliente): Promise<void> {
    const { turno, zona, nombreTaller } = await this.contexto(evento.turnoId);
    const contacto = await this.deps.clientesVehiculos.contactoDeCliente(turno.cliente.id);
    if (!contacto) return;

    const aviso = avisoParaElCliente(evento, datosDe(turno, zona), nombreTaller);
    await this.entregar({
      tipo: evento.tipo,
      usuarioId: contacto.usuarioId,
      email: contacto.email,
      aviso,
      nombreTaller,
    });
  }

  private async contexto(turnoId: number) {
    const turno = await this.deps.agenda.detalleDeTurno(turnoId);
    const { zonaHoraria, nombreTaller } = await this.deps.catalogo.obtenerConfiguracion();
    return { turno, zona: zonaHoraria, nombreTaller };
  }

  /** Notificación in-app (sólo si hay cuenta) y correo (sólo si hay dirección); los fallos se loguean sin datos personales. */
  private async entregar(destino: {
    tipo: string;
    usuarioId: number | null;
    email: string | null;
    aviso: Aviso;
    nombreTaller: string;
  }): Promise<void> {
    const { tipo, usuarioId, email, aviso, nombreTaller } = destino;

    if (usuarioId !== null) {
      try {
        await this.deps.notificaciones.crear(usuarioId, {
          tipo,
          titulo: aviso.titulo,
          cuerpo: aviso.cuerpo,
          ruta: aviso.ruta,
        });
      } catch (error) {
        this.deps.logger.error({ err: error, evento: tipo }, 'No se pudo guardar la notificación');
      }
    }

    if (email !== null) {
      try {
        await this.deps.mailer.enviar({
          para: email,
          asunto: aviso.titulo,
          texto: textoDeCorreo(aviso, this.deps.appUrl, nombreTaller),
        });
      } catch (error) {
        this.deps.logger.error({ err: error, evento: tipo }, 'No se pudo enviar el correo');
      }
    }
  }
}

const datosDe = (turno: TurnoDetallado, zona: string): DatosDeTurno => ({
  inicio: turno.turno.rango.inicio,
  zona,
  vehiculo: turno.vehiculo,
  puestoCodigo: turno.puesto.codigo,
});

function avisoParaElCliente(evento: EventoParaElCliente, datos: DatosDeTurno, nombreTaller: string): Aviso {
  switch (evento.tipo) {
    case 'turno.confirmado':
      return avisoDeTurnoConfirmado(datos, nombreTaller);
    case 'turno.cancelado':
      return avisoDeTurnoCancelado(datos, evento.canceladoPor, evento.motivo);
    case 'turno.reprogramado':
      return avisoDeTurnoReprogramado(datos);
  }
}
