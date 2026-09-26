import type { EstadoTurno } from '@taller/shared';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { datosErrorPostgres } from '../../src/shared/errors/postgres';
import { errorSql, SQLSTATE } from '../db';
import {
  crearCliente,
  crearPuesto,
  crearTriaje,
  crearTurno,
  crearUsuario,
  crearVehiculo,
  hora,
  rangoHoras,
} from '../factories';

const SOBRETURNO = { code: SQLSTATE.EXCLUSION, constraint: 'ex_turno_sin_superposicion' };
const ESTADOS_ACTIVOS = ['PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO'] as const;
const ESTADOS_INACTIVOS = ['COMPLETADO', 'CANCELADO', 'AUSENTE', 'EXPIRADO'] as const;

// Una pre-reserva exige vencimiento (I7).
const conEstado = (estado: EstadoTurno) =>
  estado === 'PRE_RESERVADO' ? { estado, expiraEn: hora(48) } : { estado };

describe('I1: un puesto no tiene dos turnos activos superpuestos', () => {
  it.each(ESTADOS_ACTIVOS)('un turno %s bloquea el hueco', async (estado) => {
    const puesto = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10), ...conEstado(estado) });

    await expect(errorSql(crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) }))).resolves.toEqual(
      SOBRETURNO,
    );
  });

  it.each([
    ['solapa el final', 9.5, 10.5],
    ['solapa el inicio', 8.5, 9.5],
    ['lo contiene', 8, 11],
    ['queda dentro', 9.25, 9.75],
  ])('rechaza un turno que %s', async (_caso, desde, hasta) => {
    const puesto = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) });

    await expect(
      errorSql(crearTurno({ puestoId: puesto.id, rango: rangoHoras(desde, hasta) })),
    ).resolves.toEqual(SOBRETURNO);
  });

  it.each(ESTADOS_INACTIVOS)('un turno %s no bloquea el hueco', async (estado) => {
    const puesto = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10), estado });

    await expect(crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) })).resolves.toBeDefined();
  });

  it('un turno inactivo puede solaparse con uno activo', async () => {
    const puesto = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) });

    await expect(
      crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10), estado: 'CANCELADO' }),
    ).resolves.toBeDefined();
  });

  it('acepta turnos contiguos (el rango es semiabierto) y en otro puesto', async () => {
    const puesto = await crearPuesto();
    const otro = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) });

    await expect(crearTurno({ puestoId: puesto.id, rango: rangoHoras(10, 11) })).resolves.toBeDefined();
    await expect(crearTurno({ puestoId: puesto.id, rango: rangoHoras(8, 9) })).resolves.toBeDefined();
    await expect(crearTurno({ puestoId: otro.id, rango: rangoHoras(9, 10) })).resolves.toBeDefined();
  });

  it('con dos inserciones concurrentes del mismo hueco falla exactamente una', async () => {
    const base = {
      puestoId: (await crearPuesto()).id,
      clienteId: (await crearCliente()).id,
      vehiculoId: (await crearVehiculo()).id,
      creadoPor: (await crearUsuario()).id,
    };

    // Varias rondas: una sola podría pasar por azar de scheduling.
    for (let ronda = 0; ronda < 20; ronda++) {
      const desde = ronda * 2;
      const resultados = await Promise.allSettled([
        crearTurno({ ...base, rango: rangoHoras(desde, desde + 1) }),
        crearTurno({ ...base, rango: rangoHoras(desde + 0.5, desde + 1.5) }),
      ]);

      const rechazados = resultados.filter((r) => r.status === 'rejected');
      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(rechazados).toHaveLength(1);
      expect(datosErrorPostgres(rechazados[0]?.reason)).toEqual(SOBRETURNO);
    }
  });
});

describe('I7: todo turno del agente IA tiene triaje y toda pre-reserva tiene vencimiento', () => {
  it('rechaza un turno AGENTE_IA sin triaje', async () => {
    await expect(errorSql(crearTurno({ origen: 'AGENTE_IA' }))).resolves.toEqual({
      code: SQLSTATE.CHECK,
      constraint: 'ck_turno_origen_ia',
    });
  });

  it('acepta un turno AGENTE_IA con triaje y uno de mostrador sin él', async () => {
    const triaje = await crearTriaje();

    await expect(crearTurno({ origen: 'AGENTE_IA', triajeId: triaje.id })).resolves.toBeDefined();
    await expect(crearTurno({ origen: 'MOSTRADOR', rango: rangoHoras(12, 13) })).resolves.toBeDefined();
  });

  it('rechaza una pre-reserva sin vencimiento', async () => {
    await expect(errorSql(crearTurno({ estado: 'PRE_RESERVADO' }))).resolves.toEqual({
      code: SQLSTATE.CHECK,
      constraint: 'ck_turno_expiracion',
    });
  });

  it('acepta una pre-reserva con vencimiento y un turno confirmado sin él', async () => {
    await expect(crearTurno({ estado: 'PRE_RESERVADO', expiraEn: hora(48) })).resolves.toBeDefined();
    await expect(crearTurno({ estado: 'CONFIRMADO', rango: rangoHoras(12, 13) })).resolves.toBeDefined();
  });
});

// SQL crudo: el customType nunca emitiría estos rangos, y lo que se prueba es el CHECK de la base.
describe('rangos de agenda: acotados y semiabiertos [)', () => {
  const INVALIDOS = [
    ['vacío', 'empty'],
    ['sin límite inferior', '(,2030-01-07 10:00+00)'],
    ['sin límite superior', '[2030-01-07 09:00+00,)'],
    ['con borde inferior abierto', '(2030-01-07 09:00+00,2030-01-07 10:00+00)'],
    ['con borde superior cerrado', '[2030-01-07 09:00+00,2030-01-07 10:00+00]'],
  ] as const;

  it.each(INVALIDOS)('un turno rechaza un rango %s', async (_caso, rango) => {
    const [cliente, vehiculo, puesto, usuario] = [
      await crearCliente(),
      await crearVehiculo(),
      await crearPuesto(),
      await crearUsuario(),
    ];

    await expect(
      errorSql(
        db.execute(sql`
          INSERT INTO turnos (cliente_id, vehiculo_id, puesto_id, creado_por, rango, estado, origen)
          VALUES (${cliente.id}, ${vehiculo.id}, ${puesto.id}, ${usuario.id}, ${rango}::tstzrange, 'CONFIRMADO', 'MOSTRADOR')`),
      ),
    ).resolves.toEqual({ code: SQLSTATE.CHECK, constraint: 'ck_turno_rango' });
  });

  it.each(INVALIDOS)('un bloqueo rechaza un rango %s', async (_caso, rango) => {
    const usuario = await crearUsuario();

    await expect(
      errorSql(
        db.execute(sql`
          INSERT INTO bloqueos_agenda (rango, motivo, creado_por)
          VALUES (${rango}::tstzrange, 'Feriado', ${usuario.id})`),
      ),
    ).resolves.toEqual({ code: SQLSTATE.CHECK, constraint: 'ck_bloqueo_rango' });
  });
});
