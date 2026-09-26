import { describe, expect, it } from 'vitest';
import { errorSql, SQLSTATE } from '../db';
import { crearConversacion, crearOt, crearTriaje, crearTurno, crearVehiculo, rangoHoras } from '../factories';

const unico = (constraint: string) => ({ code: SQLSTATE.UNIQUE, constraint });

describe('I6: un turno origina a lo sumo una OT; un triaje, un turno; una conversación, un triaje', () => {
  it('un turno no puede originar dos OT', async () => {
    const turno = await crearTurno();
    await crearOt({ turnoId: turno.id });

    // Otro vehículo: así lo que falla es el turno repetido y no la OT abierta del vehículo (I4).
    await expect(
      errorSql(crearOt({ turnoId: turno.id, vehiculoId: (await crearVehiculo()).id })),
    ).resolves.toEqual(unico('ordenes_trabajo_turno_id_key'));
  });

  it('un triaje no puede originar dos turnos', async () => {
    const triaje = await crearTriaje();
    await crearTurno({ triajeId: triaje.id, rango: rangoHoras(9, 10) });

    await expect(errorSql(crearTurno({ triajeId: triaje.id, rango: rangoHoras(11, 12) }))).resolves.toEqual(
      unico('turnos_triaje_id_key'),
    );
  });

  it('una conversación no puede tener dos triajes', async () => {
    const conversacion = await crearConversacion();
    await crearTriaje({ conversacionId: conversacion.id });

    await expect(errorSql(crearTriaje({ conversacionId: conversacion.id }))).resolves.toEqual(
      unico('triajes_conversacion_id_key'),
    );
  });

  it('las OT sin turno y los turnos sin triaje pueden repetirse', async () => {
    await crearOt({ turnoId: null });
    await expect(crearOt({ turnoId: null })).resolves.toBeDefined();

    await crearTurno({ triajeId: null, rango: rangoHoras(9, 10) });
    await expect(crearTurno({ triajeId: null, rango: rangoHoras(11, 12) })).resolves.toBeDefined();
  });
});
