import type { Severidad } from '@taller/shared';

/** Lo que un aviso de turno necesita saber del turno. */
export interface DatosDeTurno {
  inicio: Date;
  zona: string;
  vehiculo: { marca: string; modelo: string; patente: string };
  puestoCodigo: string;
}

export interface Aviso {
  titulo: string;
  cuerpo: string;
  /** Ruta de la SPA a la que lleva el aviso. */
  ruta: string;
}

// Rutas del mapa de docs/02 §12.1: el staff ve la agenda en /taller, el cliente sus turnos en /cliente.
const RUTA_AGENDA_DEL_TALLER = '/taller/agenda';
const RUTA_TURNOS_DEL_CLIENTE = '/cliente/turnos';

/** "lun 7/1 a las 09:00", en la hora de pared del taller. */
export function formatearMomento(inicio: Date, zona: string): string {
  const partes = new Intl.DateTimeFormat('es-AR', {
    timeZone: zona,
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(inicio);
  const valor = (tipo: Intl.DateTimeFormatPartTypes) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  return `${valor('weekday').replace('.', '')} ${valor('day')}/${valor('month')} a las ${valor('hour')}:${valor('minute')}`;
}

const descripcionDelVehiculo = ({ vehiculo }: DatosDeTurno) =>
  `${vehiculo.marca} ${vehiculo.modelo} (${vehiculo.patente})`;

/** Para el ADMIN: hay una pre-reserva que confirmar antes de que venza. `severidad` sólo viene del asistente. */
export function avisoDePreReserva(turno: DatosDeTurno, severidad: Severidad | null): Aviso {
  const momento = formatearMomento(turno.inicio, turno.zona);
  return {
    titulo: severidad ? 'Nueva pre-reserva del asistente' : 'Nueva pre-reserva',
    cuerpo:
      `${descripcionDelVehiculo(turno)}, ${momento}, puesto ${turno.puestoCodigo}.` +
      `${severidad ? ` Severidad ${severidad}.` : ''} Confirmala antes de que venza.`,
    ruta: RUTA_AGENDA_DEL_TALLER,
  };
}

export function avisoDeTurnoConfirmado(turno: DatosDeTurno, nombreTaller: string): Aviso {
  return {
    titulo: 'Turno confirmado',
    cuerpo: `Tu turno del ${formatearMomento(turno.inicio, turno.zona)} para ${descripcionDelVehiculo(turno)} está confirmado. Te esperamos en ${nombreTaller}.`,
    ruta: RUTA_TURNOS_DEL_CLIENTE,
  };
}

export function avisoDeTurnoCancelado(
  turno: DatosDeTurno,
  canceladoPor: 'CLIENTE' | 'TALLER',
  motivo: string | null,
): Aviso {
  const turnoCancelado = `turno del ${formatearMomento(turno.inicio, turno.zona)} para ${descripcionDelVehiculo(turno)}`;
  const cuerpo =
    canceladoPor === 'CLIENTE'
      ? `Cancelaste tu ${turnoCancelado}.`
      : `El taller canceló tu ${turnoCancelado}.${motivo ? ` Motivo: ${motivo}.` : ''} Podés pedir otro horario cuando quieras.`;
  return { titulo: 'Turno cancelado', cuerpo, ruta: RUTA_TURNOS_DEL_CLIENTE };
}

export function avisoDeTurnoReprogramado(turno: DatosDeTurno): Aviso {
  return {
    titulo: 'Turno reprogramado',
    cuerpo: `El taller movió tu turno de ${descripcionDelVehiculo(turno)} al ${formatearMomento(turno.inicio, turno.zona)}. Si no te viene bien, comunicate con el taller.`,
    ruta: RUTA_TURNOS_DEL_CLIENTE,
  };
}

/** Cuerpo del correo: el aviso más el vínculo a la pantalla, para quien lo abre fuera de la app. */
export function textoDeCorreo(aviso: Aviso, appUrl: string, nombreTaller: string): string {
  const vinculo = `${appUrl.replace(/\/+$/, '')}${aviso.ruta}`;
  return `${aviso.cuerpo}\n\nVer en la app: ${vinculo}\n\n${nombreTaller}`;
}
