import type { Tx } from '../../shared/types';
import { configuracionTaller, horariosHabiles, puestosTrabajo } from '../schema';

// El resto de los parámetros toma el default del DDL (docs/03 §3, sección 4).
export async function sembrarConfiguracion(tx: Tx): Promise<void> {
  await tx
    .insert(configuracionTaller)
    .values({
      nombreTaller: 'Taller MechClinic',
      telefonoContacto: '+54 11 5555-0100',
      tarifaHoraManoObra: '25000.00',
    })
    .onConflictDoNothing();
}

// docs/03 §8: 2 elevadores, 1 fosa y 1 box.
const PUESTOS = [
  { codigo: 'E1', nombre: 'Elevador 1', tipo: 'ELEVADOR', orden: 1 },
  { codigo: 'E2', nombre: 'Elevador 2', tipo: 'ELEVADOR', orden: 2 },
  { codigo: 'F1', nombre: 'Fosa 1', tipo: 'FOSA', orden: 3 },
  { codigo: 'B1', nombre: 'Box 1', tipo: 'BOX', orden: 4 },
] satisfies (typeof puestosTrabajo.$inferInsert)[];

// Lunes a viernes 08:00–12:00 y 14:00–18:00; sábados 08:00–12:00 (ISO-8601: 1 = lunes).
const DIAS_HABILES = [1, 2, 3, 4, 5];
const SABADO = 6;
const HORARIOS = [
  ...DIAS_HABILES.flatMap((diaSemana) => [
    { diaSemana, horaDesde: '08:00', horaHasta: '12:00' },
    { diaSemana, horaDesde: '14:00', horaHasta: '18:00' },
  ]),
  { diaSemana: SABADO, horaDesde: '08:00', horaHasta: '12:00' },
] satisfies (typeof horariosHabiles.$inferInsert)[];

export async function sembrarAgenda(tx: Tx): Promise<void> {
  await tx.insert(puestosTrabajo).values(PUESTOS).onConflictDoNothing();
  await tx.insert(horariosHabiles).values(HORARIOS).onConflictDoNothing();
}
