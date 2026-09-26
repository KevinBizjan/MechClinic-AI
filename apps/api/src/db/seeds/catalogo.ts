import { eq } from 'drizzle-orm';
import type { Tx } from '../../shared/types';
import { intervalosMantenimiento, repuestos, subsistemas } from '../schema';

// Precios de referencia en pesos; el presupuesto los copia como snapshot (docs/03 §1).
export const REPUESTOS = [
  {
    codigo: 'ACE-5W30',
    descripcion: 'Aceite sintético 5W-30 (litro)',
    marca: 'Motul',
    precioReferencia: '12500.00',
  },
  { codigo: 'FIL-ACEITE', descripcion: 'Filtro de aceite', marca: 'Mahle', precioReferencia: '8500.00' },
  { codigo: 'FIL-AIRE', descripcion: 'Filtro de aire', marca: 'Mahle', precioReferencia: '11000.00' },
  {
    codigo: 'FIL-COMBUSTIBLE',
    descripcion: 'Filtro de combustible',
    marca: 'Mahle',
    precioReferencia: '14500.00',
  },
  {
    codigo: 'FIL-HABITACULO',
    descripcion: 'Filtro de habitáculo',
    marca: 'Mahle',
    precioReferencia: '9500.00',
  },
  { codigo: 'BUJIA', descripcion: 'Bujía de encendido', marca: 'Bosch', precioReferencia: '6500.00' },
  {
    codigo: 'KIT-DISTRIBUCION',
    descripcion: 'Kit de distribución (correa, tensor y rodillos)',
    marca: 'Gates',
    precioReferencia: '185000.00',
  },
  { codigo: 'BOMBA-AGUA', descripcion: 'Bomba de agua', marca: 'Gates', precioReferencia: '65000.00' },
  {
    codigo: 'KIT-EMBRAGUE',
    descripcion: 'Kit de embrague (disco, prensa y crapodina)',
    marca: 'Sachs',
    precioReferencia: '120000.00',
  },
  {
    codigo: 'PASTILLAS-DEL',
    descripcion: 'Pastillas de freno delanteras (juego)',
    marca: 'Ate',
    precioReferencia: '48000.00',
  },
  {
    codigo: 'DISCOS-DEL',
    descripcion: 'Discos de freno delanteros (par)',
    marca: 'Ate',
    precioReferencia: '95000.00',
  },
  {
    codigo: 'LIQ-FRENOS',
    descripcion: 'Líquido de frenos DOT 4 (500 ml)',
    marca: 'Ate',
    precioReferencia: '9000.00',
  },
  {
    codigo: 'REFRIGERANTE',
    descripcion: 'Líquido refrigerante de larga vida (litro)',
    marca: 'Motul',
    precioReferencia: '7000.00',
  },
  {
    codigo: 'BATERIA-60AH',
    descripcion: 'Batería 12 V 60 Ah',
    marca: 'Moura',
    precioReferencia: '145000.00',
  },
  {
    codigo: 'AMORTIGUADOR-DEL',
    descripcion: 'Amortiguador delantero',
    marca: 'Monroe',
    precioReferencia: '72000.00',
  },
] satisfies (typeof repuestos.$inferInsert)[];

// Cada fila define cada cuánto corresponde un servicio (docs/requisitos/03 §3). Con `repuesto` el match del
// próximo servicio es exacto; sin él es heurístico por subsistema y texto.
const INTERVALOS = [
  { nombre: 'Service de aceite y filtro de aceite', subsistema: 'MANTENIMIENTO', km: 10_000, meses: 12 },
  { nombre: 'Filtro de aire', subsistema: 'MANTENIMIENTO', repuesto: 'FIL-AIRE', km: 20_000, meses: 24 },
  {
    nombre: 'Filtro de combustible',
    subsistema: 'ALIMENTACION',
    repuesto: 'FIL-COMBUSTIBLE',
    km: 30_000,
    meses: 36,
  },
  {
    nombre: 'Filtro de habitáculo',
    subsistema: 'CLIMATIZACION',
    repuesto: 'FIL-HABITACULO',
    km: 15_000,
    meses: 12,
  },
  { nombre: 'Bujías', subsistema: 'ENCENDIDO_ELECTRICO', repuesto: 'BUJIA', km: 40_000 },
  {
    nombre: 'Correa de distribución',
    subsistema: 'MOTOR',
    repuesto: 'KIT-DISTRIBUCION',
    km: 60_000,
    meses: 48,
  },
  { nombre: 'Líquido de frenos', subsistema: 'FRENOS', repuesto: 'LIQ-FRENOS', meses: 24 },
  {
    nombre: 'Líquido refrigerante',
    subsistema: 'REFRIGERACION',
    repuesto: 'REFRIGERANTE',
    km: 40_000,
    meses: 24,
  },
] satisfies {
  nombre: string;
  subsistema: string;
  repuesto?: string;
  km?: number;
  meses?: number;
}[];

async function idsPorCodigo(
  tx: Tx,
  tabla: typeof subsistemas | typeof repuestos,
): Promise<Map<string, number>> {
  const filas = await tx.select({ id: tabla.id, codigo: tabla.codigo }).from(tabla);
  return new Map(filas.map(({ id, codigo }) => [codigo, id]));
}

export const idsDeSubsistemas = (tx: Tx) => idsPorCodigo(tx, subsistemas);
export const idsDeRepuestos = (tx: Tx) => idsPorCodigo(tx, repuestos);

export function requerir(ids: Map<string, number>, codigo: string): number {
  const id = ids.get(codigo);
  if (id === undefined) throw new Error(`El seed necesita "${codigo}" y no está en la base.`);
  return id;
}

export async function sembrarCatalogo(tx: Tx): Promise<void> {
  await tx.insert(repuestos).values(REPUESTOS).onConflictDoNothing();

  const idsSubsistema = await idsDeSubsistemas(tx);
  const idsRepuesto = await idsDeRepuestos(tx);
  for (const { nombre, subsistema, ...resto } of INTERVALOS) {
    // La tabla no tiene UNIQUE natural: la idempotencia se resuelve por nombre.
    const [existente] = await tx
      .select({ id: intervalosMantenimiento.id })
      .from(intervalosMantenimiento)
      .where(eq(intervalosMantenimiento.nombre, nombre))
      .limit(1);
    if (existente) continue;

    await tx.insert(intervalosMantenimiento).values({
      nombre,
      subsistemaId: requerir(idsSubsistema, subsistema),
      repuestoId: resto.repuesto ? requerir(idsRepuesto, resto.repuesto) : null,
      intervaloKm: resto.km ?? null,
      intervaloMeses: resto.meses ?? null,
    });
  }
}
