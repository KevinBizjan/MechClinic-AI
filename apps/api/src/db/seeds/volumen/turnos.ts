import { eq } from 'drizzle-orm';
import type { Tx } from '../../../shared/types';
import { puestosTrabajo, turnos, usuarios } from '../../schema';
import { idsDeSubsistemas } from '../catalogo';
import type { Generador } from './datos';

export const CANTIDAD_TURNOS = 20_000;
const UNA_HORA_MS = 60 * 60 * 1000;
const UN_DIA_MS = 24 * UNA_HORA_MS;
const VENTANA_PASADO_MS = 365 * UN_DIA_MS;
const VENTANA_FUTURO_MS = 90 * UN_DIA_MS;

const DURACIONES_MIN = [30, 45, 60, 90, 120] as const;
// Mayormente turnos pegados uno al otro, con huecos libres ocasionales. El promedio (duración+gap) tiene que
// entrar varias veces en la ventana (455 días) para alcanzar los 5.000 turnos/puesto sin agotarla antes.
const GAPS_MIN = [0, 0, 0, 0, 15, 30, 60, 120] as const;

const LOTE_TURNOS = Math.floor(65535 / 10); // clienteId, vehiculoId, puestoId, subsistemaId, rango, estado, +4

/**
 * Fase propia (transacción aparte): 20.000 turnos repartidos entre los puestos activos. Por puesto, cursor
 * cronológico estrictamente creciente con rango semiabierto `[inicio,fin)` — nunca se solapan dentro de un
 * mismo puesto, así `ex_turno_sin_superposicion` (GiST) nunca se viola, sin reintentos ni manejo de 23P01.
 */
export async function sembrarTurnosVolumen(
  tx: Tx,
  gen: Generador,
  idsVehiculo: number[],
  titularDe: Map<number, number>,
): Promise<{ idTurnoFuturo: number }> {
  const [admin] = await tx
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.rol, 'ADMIN'))
    .orderBy(usuarios.id)
    .limit(1);
  if (!admin) throw new Error('El seed de volumen necesita un administrador (¿corrió el seed base?).');
  const puestos = await tx
    .select({ id: puestosTrabajo.id })
    .from(puestosTrabajo)
    .where(eq(puestosTrabajo.activo, true));
  if (puestos.length === 0) throw new Error('El seed de volumen necesita al menos un puesto activo.');
  const idsSubsistema = [...(await idsDeSubsistemas(tx)).values()];

  const ahora = Date.now();
  const inicioVentana = ahora - VENTANA_PASADO_MS;
  const finVentana = ahora + VENTANA_FUTURO_MS;
  const porPuesto = Math.ceil(CANTIDAD_TURNOS / puestos.length);

  const filas: (typeof turnos.$inferInsert)[] = [];
  let idTurnoFuturoCandidato: number | null = null; // se resuelve por posición tras el insert

  for (const { id: puestoId } of puestos) {
    let cursor = inicioVentana;
    let generados = 0;
    while (cursor < finVentana && generados < porPuesto && filas.length < CANTIDAD_TURNOS) {
      const gap = gen.elegir(GAPS_MIN) * 60_000;
      const inicio = cursor + gap;
      if (inicio >= finVentana) break;
      const fin = inicio + gen.elegir(DURACIONES_MIN) * 60_000;

      const vehiculoId = gen.elegir(idsVehiculo);
      const clienteId = titularDe.get(vehiculoId);
      if (clienteId === undefined)
        throw new Error(`El seed de volumen no tiene titular para el vehículo ${vehiculoId}.`);

      const esFuturo = inicio >= ahora;
      let estado: (typeof turnos.$inferInsert)['estado'];
      let expiraEn: Date | undefined;
      if (esFuturo) {
        estado = gen.booleano(0.7) ? 'CONFIRMADO' : 'PRE_RESERVADO';
        if (estado === 'PRE_RESERVADO') expiraEn = new Date(ahora + 24 * UNA_HORA_MS);
      } else {
        estado = gen.elegir(['COMPLETADO', 'COMPLETADO', 'COMPLETADO', 'CANCELADO', 'AUSENTE'] as const);
      }

      filas.push({
        clienteId,
        vehiculoId,
        puestoId,
        subsistemaId: gen.elegir(idsSubsistema),
        rango: { inicio: new Date(inicio), fin: new Date(fin) },
        estado,
        origen: gen.elegir(['MOSTRADOR', 'WEB_CLIENTE'] as const),
        expiraEn,
        creadoPor: admin.id,
      });
      if (esFuturo && estado === 'CONFIRMADO' && idTurnoFuturoCandidato === null) {
        idTurnoFuturoCandidato = filas.length - 1; // índice: se traduce a id real después del insert.
      }

      cursor = fin;
      generados++;
    }
  }

  const idsTurno: number[] = [];
  for (let i = 0; i < filas.length; i += LOTE_TURNOS) {
    const devueltas = await tx
      .insert(turnos)
      .values(filas.slice(i, i + LOTE_TURNOS))
      .returning({ id: turnos.id });
    idsTurno.push(...devueltas.map((f) => f.id));
  }

  const idTurnoFuturo = idTurnoFuturoCandidato === null ? idsTurno[0] : idsTurno[idTurnoFuturoCandidato];
  if (idTurnoFuturo === undefined) throw new Error('El seed de volumen no generó ningún turno.');
  return { idTurnoFuturo };
}
