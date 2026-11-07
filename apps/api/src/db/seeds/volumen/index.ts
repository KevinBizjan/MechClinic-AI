import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { and, eq } from 'drizzle-orm';
import type { Db } from '../../../shared/types';
import { clientes } from '../../schema';
import { sembrarCatalogoVolumen } from './catalogo';
import { DNI_ANCLA, EMAIL_ANCLA, sembrarClientesVehiculos } from './clientes-vehiculos';
import { crearGenerador } from './datos';
import { sembrarOrdenesTrabajo } from './ordenes-trabajo';
import { sembrarPresupuestosVolumen } from './presupuestos';
import { sembrarTurnosVolumen } from './turnos';

// Ruta fija relativa a la raíz de apps/api (`tsx` corre con ese cwd, igual que el resto de los scripts de `db:*`).
const RUTA_FIXTURE = resolve(process.cwd(), 'scripts/perf/fixture.json');

export interface FixturePerf {
  clienteAncla: { email: string; clave: string; clienteId: number; vehiculoId: number };
  mecanico: { email: string; clave: string };
  ids: { otConItems: number; presupuesto: number; turnoFuturo: number };
}

async function escribirFixture(fixture: FixturePerf): Promise<void> {
  await mkdir(dirname(RUTA_FIXTURE), { recursive: true });
  await writeFile(RUTA_FIXTURE, `${JSON.stringify(fixture, null, 2)}\n`, 'utf-8');
}

/**
 * Seed de volumen de M9-P2 (docs/plan/notas/rendimiento.md): 2.000 clientes, 3.000 vehículos, ~800 repuestos
 * extra, 10.000 OTs con ítems, ~500 presupuestos de muestra y 20.000 turnos. Cada fase es su propia transacción
 * (no una única transacción gigante): más seguro contra presión de memoria con 35.000+ filas, y si una fase
 * falla a mitad de camino sólo hay que rehacer esa fase. Idempotente: si el cliente ancla ya existe, no hace
 * nada (igual que `sembrarDemo`). Devuelve `false` si ya estaba cargado.
 */
export async function sembrarVolumen(db: Db, clave: string): Promise<boolean> {
  const [existente] = await db
    .select({ id: clientes.id })
    .from(clientes)
    .where(and(eq(clientes.tipoDocumento, 'DNI'), eq(clientes.nroDocumento, DNI_ANCLA)))
    .limit(1);
  if (existente) return false;

  const gen = crearGenerador();

  const { idClienteAncla, idVehiculoAncla, idsVehiculo, titularDe } = await db.transaction((tx) =>
    sembrarClientesVehiculos(tx, gen, clave),
  );
  await db.transaction((tx) => sembrarCatalogoVolumen(tx, gen));
  const { idOtConItems, idsOtParaPresupuesto, mecanicos } = await db.transaction((tx) =>
    sembrarOrdenesTrabajo(tx, gen, clave, idsVehiculo, titularDe),
  );
  const { idPresupuesto } = await db.transaction((tx) =>
    sembrarPresupuestosVolumen(tx, gen, idsOtParaPresupuesto, mecanicos),
  );
  const { idTurnoFuturo } = await db.transaction((tx) =>
    sembrarTurnosVolumen(tx, gen, idsVehiculo, titularDe),
  );

  const primerMecanico = mecanicos[0];
  if (!primerMecanico) throw new Error('El seed de volumen no generó ningún mecánico.');
  await escribirFixture({
    clienteAncla: { email: EMAIL_ANCLA, clave, clienteId: idClienteAncla, vehiculoId: idVehiculoAncla },
    mecanico: { email: 'mecanico.volumen0@taller.local', clave },
    ids: { otConItems: idOtConItems, presupuesto: idPresupuesto, turnoFuturo: idTurnoFuturo },
  });

  return true;
}
