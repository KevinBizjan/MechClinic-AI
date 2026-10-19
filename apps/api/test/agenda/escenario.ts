import { db } from '../../src/db/client';
import { horariosHabiles } from '../../src/db/schema';
import { instanteLocal } from '../../src/shared/time';
import { crearCuentaCliente } from '../auth/cuentas';
import {
  crearConfiguracion,
  crearPuesto,
  crearSubsistema,
  crearTitularidad,
  crearVehiculo,
} from '../factories';

export const ZONA = 'America/Argentina/Buenos_Aires';

/** Hora de pared del taller (Buenos Aires, UTC−3 todo el año) como instante. */
export const local = (fecha: string, hhmm: string): Date => instanteLocal(fecha, hhmm, ZONA);

// Fechas fijas: el viernes de la consulta y el lunes siguiente, que es de lo que se reserva.
export const VIERNES = '2030-01-04';
export const LUNES = '2030-01-07';
export const MARTES = '2030-01-08';
export const DOMINGO = '2030-01-06';

/** Viernes 09:00 locales: horas de sobra antes del lunes, así la anticipación mínima no interviene. */
export const AHORA = local(VIERNES, '09:00');

// Los del seed (docs/03 §8): lunes a viernes 08–12 y 14–18.
const FRANJAS = [1, 2, 3, 4, 5].flatMap((diaSemana) => [
  { diaSemana, horaDesde: '08:00', horaHasta: '12:00' },
  { diaSemana, horaDesde: '14:00', horaHasta: '18:00' },
]);

/**
 * Taller listo para reservar: configuración por defecto (granularidad 30 min, anticipación 2 h, pre-reserva de
 * 24 h), horario de lunes a viernes, `puestos` puestos y un subsistema de `duracionMin` minutos.
 */
export async function crearAgenda({ puestos = 1, duracionMin = 60 } = {}) {
  await crearConfiguracion();
  await db.insert(horariosHabiles).values(FRANJAS);
  const puestosCreados = [];
  for (let orden = 1; orden <= puestos; orden++) {
    puestosCreados.push(await crearPuesto({ codigo: `E${orden}`, nombre: `Elevador ${orden}`, orden }));
  }
  const subsistema = await crearSubsistema({ duracionEstimadaMin: duracionMin });
  return { puestos: puestosCreados, subsistema };
}

/** Una cuenta de cliente con un vehículo propio. */
export async function crearClienteConVehiculo() {
  const cuenta = await crearCuentaCliente();
  const vehiculo = await crearVehiculo();
  await crearTitularidad({ clienteId: cuenta.cliente.id, vehiculoId: vehiculo.id });
  return { ...cuenta, vehiculo };
}
