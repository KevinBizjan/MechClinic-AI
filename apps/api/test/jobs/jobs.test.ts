import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { conversacionesIa, presupuestos, turnos } from '../../src/db/schema';
import type { TareaProgramada } from '../../src/jobs/tareas';
import { contenedorDeTest } from '../app';
import {
  crearConfiguracion,
  crearConversacion,
  crearPresupuesto,
  crearTurno,
  crearUsuario,
} from '../factories';

// Cada job es un UPDATE idempotente (docs/02 §7.8): acá se prueba su SQL contra la base, con el reloj fijado.

let ahora: Date;
let tareas: Record<string, TareaProgramada>;

const MS_POR_HORA = 3_600_000;
const horas = (n: number) => n * MS_POR_HORA;

function conReloj(instante: string) {
  ahora = new Date(instante);
  const { tareas: lista } = contenedorDeTest(() => ahora);
  tareas = Object.fromEntries(lista.map((tarea) => [tarea.nombre, tarea]));
}

const ejecutar = (nombre: string) => {
  const tarea = tareas[nombre];
  if (!tarea) throw new Error(`No existe el job ${nombre}.`);
  return tarea.ejecutar();
};

beforeEach(async () => {
  await crearConfiguracion();
  conReloj('2030-01-10T15:00:00Z');
});

describe('los 3 jobs de docs/02 §7.8', () => {
  it('están programados con las frecuencias del documento', () => {
    expect(Object.values(tareas).map(({ nombre, expresion }) => [nombre, expresion])).toEqual([
      ['expirar-prereservas', '*/5 * * * *'],
      ['vencer-presupuestos', '10 0 * * *'],
      ['abandonar-conversaciones', '0 * * * *'],
    ]);
  });
});

describe('expirar-prereservas', () => {
  const estadoDe = async (id: number) => (await db.select().from(turnos).where(eq(turnos.id, id)))[0]?.estado;

  it('pasa a EXPIRADO las pre-reservas vencidas y deja las vigentes', async () => {
    const vencida = await crearTurno({ estado: 'PRE_RESERVADO', expiraEn: new Date(ahora.getTime() - 1) });
    const justo = await crearTurno({ estado: 'PRE_RESERVADO', expiraEn: ahora });
    const vigente = await crearTurno({
      estado: 'PRE_RESERVADO',
      expiraEn: new Date(ahora.getTime() + horas(1)),
    });

    const cambiadas = await ejecutar('expirar-prereservas');

    expect(cambiadas).toBe(2);
    expect(await estadoDe(vencida.id)).toBe('EXPIRADO');
    expect(await estadoDe(justo.id)).toBe('EXPIRADO');
    expect(await estadoDe(vigente.id)).toBe('PRE_RESERVADO');
  });

  it('no toca los turnos que no son pre-reservas, por viejos que sean', async () => {
    const confirmado = await crearTurno({
      estado: 'CONFIRMADO',
      expiraEn: new Date(ahora.getTime() - horas(100)),
    });
    const cancelado = await crearTurno({ estado: 'CANCELADO' });

    expect(await ejecutar('expirar-prereservas')).toBe(0);
    expect(await estadoDe(confirmado.id)).toBe('CONFIRMADO');
    expect(await estadoDe(cancelado.id)).toBe('CANCELADO');
  });

  it('es idempotente: la segunda corrida no encuentra nada', async () => {
    await crearTurno({ estado: 'PRE_RESERVADO', expiraEn: new Date(ahora.getTime() - horas(1)) });

    expect(await ejecutar('expirar-prereservas')).toBe(1);
    expect(await ejecutar('expirar-prereservas')).toBe(0);
  });

  it('libera el puesto: el hueco vuelve a poder reservarse', async () => {
    const vencida = await crearTurno({ estado: 'PRE_RESERVADO', expiraEn: new Date(ahora.getTime() - 1) });

    await ejecutar('expirar-prereservas');

    await expect(crearTurno({ puestoId: vencida.puestoId, rango: vencida.rango })).resolves.toBeDefined();
  });
});

describe('vencer-presupuestos', () => {
  async function emitido(validoHasta: string) {
    return crearPresupuesto({ estado: 'EMITIDO', emitidoEn: new Date('2030-01-01T12:00:00Z'), validoHasta });
  }
  const estadoDe = async (id: number) =>
    (await db.select().from(presupuestos).where(eq(presupuestos.id, id)))[0]?.estado;

  it('vence los emitidos cuya vigencia terminó ayer, y no los que valen hoy o después', async () => {
    // Ahora son las 12:00 del 10 de enero en Buenos Aires.
    const ayer = await emitido('2030-01-09');
    const hoy = await emitido('2030-01-10');
    const manana = await emitido('2030-01-11');

    expect(await ejecutar('vencer-presupuestos')).toBe(1);

    expect(await estadoDe(ayer.id)).toBe('VENCIDO');
    expect(await estadoDe(hoy.id)).toBe('EMITIDO');
    expect(await estadoDe(manana.id)).toBe('EMITIDO');
  });

  it('cuenta "hoy" con el día del taller, no el de la base: a las 22:00 locales todavía vale el día de hoy', async () => {
    // 01:00 UTC del 10 son las 22:00 del 9 en Buenos Aires: en UTC ya es "mañana".
    conReloj('2030-01-10T01:00:00Z');
    const venceHoyLocal = await emitido('2030-01-09');
    const ayerLocal = await emitido('2030-01-08');

    await ejecutar('vencer-presupuestos');

    expect(await estadoDe(venceHoyLocal.id)).toBe('EMITIDO');
    expect(await estadoDe(ayerLocal.id)).toBe('VENCIDO');
  });

  it('sólo toca los emitidos: un borrador, uno aprobado o uno anulado conservan su estado', async () => {
    const usuario = await crearUsuario();
    const borrador = await crearPresupuesto({ estado: 'BORRADOR' });
    const aprobado = await crearPresupuesto({
      estado: 'APROBADO',
      emitidoEn: new Date('2030-01-01T12:00:00Z'),
      validoHasta: '2030-01-02',
      respondidoEn: new Date('2030-01-02T12:00:00Z'),
      respondidoPor: usuario.id,
    });
    const anulado = await crearPresupuesto({ estado: 'ANULADO' });

    expect(await ejecutar('vencer-presupuestos')).toBe(0);

    expect(await estadoDe(borrador.id)).toBe('BORRADOR');
    expect(await estadoDe(aprobado.id)).toBe('APROBADO');
    expect(await estadoDe(anulado.id)).toBe('ANULADO');
  });

  it('es idempotente', async () => {
    await emitido('2030-01-01');

    expect(await ejecutar('vencer-presupuestos')).toBe(1);
    expect(await ejecutar('vencer-presupuestos')).toBe(0);
  });
});

describe('abandonar-conversaciones', () => {
  const estadoDe = async (id: number) =>
    (await db.select().from(conversacionesIa).where(eq(conversacionesIa.id, id)))[0]?.estado;
  const sinActividadHace = (milisegundos: number) => new Date(ahora.getTime() - milisegundos);

  it('abandona las abiertas con más de 24 h sin actividad', async () => {
    const activa = await crearConversacion({ estado: 'ACTIVA', actualizadoEn: sinActividadHace(horas(25)) });
    const completa = await crearConversacion({
      estado: 'TRIAJE_COMPLETO',
      actualizadoEn: sinActividadHace(horas(48)),
    });
    const consulta = await crearConversacion({
      tipo: 'CONSULTA',
      actualizadoEn: sinActividadHace(horas(30)),
    });

    expect(await ejecutar('abandonar-conversaciones')).toBe(3);

    expect(await estadoDe(activa.id)).toBe('ABANDONADA');
    expect(await estadoDe(completa.id)).toBe('ABANDONADA');
    expect(await estadoDe(consulta.id)).toBe('ABANDONADA');
  });

  it('respeta el límite: las de 24 h justas o menos siguen abiertas', async () => {
    const justa = await crearConversacion({ actualizadoEn: sinActividadHace(horas(24)) });
    const reciente = await crearConversacion({ actualizadoEn: sinActividadHace(horas(23)) });
    const pasadaPorPoco = await crearConversacion({ actualizadoEn: sinActividadHace(horas(24) + 1) });

    expect(await ejecutar('abandonar-conversaciones')).toBe(1);

    expect(await estadoDe(justa.id)).toBe('ACTIVA');
    expect(await estadoDe(reciente.id)).toBe('ACTIVA');
    expect(await estadoDe(pasadaPorPoco.id)).toBe('ABANDONADA');
  });

  it('no toca las que ya terminaron', async () => {
    const reservada = await crearConversacion({
      estado: 'RESERVADA',
      actualizadoEn: sinActividadHace(horas(100)),
    });
    const derivada = await crearConversacion({
      estado: 'DERIVADA',
      actualizadoEn: sinActividadHace(horas(100)),
    });

    expect(await ejecutar('abandonar-conversaciones')).toBe(0);

    expect(await estadoDe(reservada.id)).toBe('RESERVADA');
    expect(await estadoDe(derivada.id)).toBe('DERIVADA');
  });

  it('es idempotente', async () => {
    await crearConversacion({ actualizadoEn: sinActividadHace(horas(25)) });

    expect(await ejecutar('abandonar-conversaciones')).toBe(1);
    expect(await ejecutar('abandonar-conversaciones')).toBe(0);
  });
});
