import { describe, expect, it } from 'vitest';
import {
  avisoDePreReserva,
  avisoDeTurnoCancelado,
  avisoDeTurnoConfirmado,
  avisoDeTurnoReprogramado,
  type DatosDeTurno,
  formatearMomento,
  textoDeCorreo,
} from '../mensajes-de-turno';

const BA = 'America/Argentina/Buenos_Aires';
// Lunes 7 de enero de 2030, 09:00 en Buenos Aires.
const INICIO = new Date('2030-01-07T12:00:00Z');
const turno: DatosDeTurno = {
  inicio: INICIO,
  zona: BA,
  vehiculo: { marca: 'Fiat', modelo: 'Cronos', patente: 'AE412PZ' },
  puestoCodigo: 'E1',
};

describe('formatearMomento', () => {
  it('muestra día de la semana, fecha y hora en la zona del taller', () => {
    expect(formatearMomento(INICIO, BA)).toBe('lun 7/1 a las 09:00');
  });

  it('cambia de día según la zona', () => {
    // 02:30 UTC del martes son las 23:30 del lunes en Buenos Aires.
    expect(formatearMomento(new Date('2030-01-08T02:30:00Z'), BA)).toBe('lun 7/1 a las 23:30');
    expect(formatearMomento(new Date('2030-01-08T02:30:00Z'), 'UTC')).toBe('mar 8/1 a las 02:30');
  });

  it('usa la hora de 24 h: la medianoche es 00:00', () => {
    expect(formatearMomento(new Date('2030-01-07T03:00:00Z'), BA)).toBe('lun 7/1 a las 00:00');
  });

  it('un sábado y un domingo llevan su nombre', () => {
    expect(formatearMomento(new Date('2030-01-12T15:00:00Z'), BA)).toBe('sáb 12/1 a las 12:00');
    expect(formatearMomento(new Date('2030-01-13T15:00:00Z'), BA)).toBe('dom 13/1 a las 12:00');
  });
});

describe('avisoDePreReserva (para el ADMIN)', () => {
  it('sin severidad es un pedido de la web y lleva a la agenda del taller', () => {
    expect(avisoDePreReserva(turno, null)).toEqual({
      titulo: 'Nueva pre-reserva',
      cuerpo: 'Fiat Cronos (AE412PZ), lun 7/1 a las 09:00, puesto E1. Confirmala antes de que venza.',
      ruta: '/taller/agenda',
    });
  });

  it('con severidad es del asistente y la menciona', () => {
    const aviso = avisoDePreReserva(turno, 'ALTA');

    expect(aviso.titulo).toBe('Nueva pre-reserva del asistente');
    expect(aviso.cuerpo).toBe(
      'Fiat Cronos (AE412PZ), lun 7/1 a las 09:00, puesto E1. Severidad ALTA. Confirmala antes de que venza.',
    );
  });
});

describe('avisos al cliente', () => {
  it('confirmado: nombra el turno y el taller, y lleva a Mis turnos', () => {
    expect(avisoDeTurnoConfirmado(turno, 'Taller Sur')).toEqual({
      titulo: 'Turno confirmado',
      cuerpo:
        'Tu turno del lun 7/1 a las 09:00 para Fiat Cronos (AE412PZ) está confirmado. Te esperamos en Taller Sur.',
      ruta: '/cliente/turnos',
    });
  });

  it('cancelado por el cliente: confirma su propia acción', () => {
    expect(avisoDeTurnoCancelado(turno, 'CLIENTE', null)).toEqual({
      titulo: 'Turno cancelado',
      cuerpo: 'Cancelaste tu turno del lun 7/1 a las 09:00 para Fiat Cronos (AE412PZ).',
      ruta: '/cliente/turnos',
    });
  });

  it('cancelado por el taller: con motivo lo cuenta, sin motivo no inventa uno', () => {
    const sinMotivo = avisoDeTurnoCancelado(turno, 'TALLER', null);
    const conMotivo = avisoDeTurnoCancelado(turno, 'TALLER', 'Falta de personal');

    expect(sinMotivo.cuerpo).toBe(
      'El taller canceló tu turno del lun 7/1 a las 09:00 para Fiat Cronos (AE412PZ). Podés pedir otro horario cuando quieras.',
    );
    expect(conMotivo.cuerpo).toBe(
      'El taller canceló tu turno del lun 7/1 a las 09:00 para Fiat Cronos (AE412PZ). Motivo: Falta de personal. Podés pedir otro horario cuando quieras.',
    );
  });

  it('reprogramado: dice el horario nuevo', () => {
    expect(avisoDeTurnoReprogramado(turno)).toEqual({
      titulo: 'Turno reprogramado',
      cuerpo:
        'El taller movió tu turno de Fiat Cronos (AE412PZ) al lun 7/1 a las 09:00. Si no te viene bien, comunicate con el taller.',
      ruta: '/cliente/turnos',
    });
  });
});

describe('textoDeCorreo', () => {
  const aviso = avisoDeTurnoConfirmado(turno, 'Taller Sur');

  it('suma el vínculo a la pantalla y el nombre del taller', () => {
    expect(textoDeCorreo(aviso, 'https://taller.ejemplo.com', 'Taller Sur')).toBe(
      `${aviso.cuerpo}\n\nVer en la app: https://taller.ejemplo.com/cliente/turnos\n\nTaller Sur`,
    );
  });

  it('no duplica la barra final de la URL', () => {
    expect(textoDeCorreo(aviso, 'https://taller.ejemplo.com/', 'Taller Sur')).toContain(
      'https://taller.ejemplo.com/cliente/turnos',
    );
    expect(textoDeCorreo(aviso, 'https://taller.ejemplo.com/', 'Taller Sur')).not.toContain('com//');
  });
});
