import type { EstadoPresupuesto } from '@taller/shared';
import { sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { errorSql, SQLSTATE } from '../db';
import {
  crearItemPresupuesto,
  crearOt,
  crearOtItem,
  crearPresupuesto,
  crearRenglon,
  crearRepuesto,
  crearUsuario,
  dia,
} from '../factories';

const unico = (constraint: string) => ({ code: SQLSTATE.UNIQUE, constraint });
const check = (constraint: string) => ({ code: SQLSTATE.CHECK, constraint });

const EMITIDO = { emitidoEn: dia(1), validoHasta: '2030-01-08' };

// Campos que cada estado exige (I10) para probar las demás reglas sin tropezar con esta.
async function camposDe(estado: EstadoPresupuesto) {
  if (estado === 'BORRADOR' || estado === 'ANULADO') return { estado };
  if (estado === 'EMITIDO' || estado === 'VENCIDO') return { estado, ...EMITIDO };
  return { estado, ...EMITIDO, respondidoEn: dia(2), respondidoPor: (await crearUsuario()).id };
}

describe('I5: una OT tiene a lo sumo un presupuesto en borrador o emitido', () => {
  it.each(['BORRADOR', 'EMITIDO'] as const)(
    'un presupuesto %s impide crear otro de la misma OT',
    async (estado) => {
      const ot = await crearOt();
      await crearPresupuesto({ otId: ot.id, ...(await camposDe(estado)) });

      await expect(errorSql(crearPresupuesto({ otId: ot.id }))).resolves.toEqual(
        unico('ux_presupuesto_en_curso'),
      );
    },
  );

  it.each(['APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO', 'VENCIDO', 'ANULADO'] as const)(
    'con el anterior %s se puede crear otro',
    async (estado) => {
      const ot = await crearOt();
      await crearPresupuesto({ otId: ot.id, ...(await camposDe(estado)) });

      await expect(crearPresupuesto({ otId: ot.id })).resolves.toBeDefined();
    },
  );

  it('otra OT puede tener su propio presupuesto en curso', async () => {
    await crearPresupuesto();

    await expect(crearPresupuesto()).resolves.toBeDefined();
  });
});

describe('I8: el subtotal es cantidad × precio, redondeado a 2 decimales', () => {
  const CASOS = [
    ['1.50', '100.10', '150.15'],
    ['2.50', '0.33', '0.83'],
    ['0.01', '0.01', '0.00'],
    ['3.00', '19999.99', '59999.97'],
  ] as const;

  it.each(CASOS)('un ítem de presupuesto de %s × %s vale %s', async (cantidad, precioUnitario, esperado) => {
    const item = await crearItemPresupuesto({ cantidad, precioUnitario });

    expect(item.subtotal).toBe(esperado);
  });

  it.each(CASOS)('un ítem de OT de %s × %s vale %s', async (cantidad, precioUnitario, esperado) => {
    const item = await crearOtItem({ cantidad, precioUnitario });

    expect(item.subtotal).toBe(esperado);
  });

  it('no permite escribir el subtotal a mano', async () => {
    const renglon = await crearRenglon();

    const error = await errorSql(
      db.execute(sql`
        INSERT INTO presupuesto_items (renglon_id, tipo, descripcion, cantidad, precio_unitario, subtotal)
        VALUES (${renglon.id}, 'MANO_OBRA', 'x', 1, 1, 999)`),
    );
    expect(error.code).toBe(SQLSTATE.GENERATED_ALWAYS);
  });
});

describe('I9: cantidades positivas y precios no negativos', () => {
  it.each([
    ['presupuesto_items_cantidad_check', crearItemPresupuesto, 'cantidad', ['0.00', '-1.00'], ['0.01']],
    ['presupuesto_items_precio_unitario_check', crearItemPresupuesto, 'precioUnitario', ['-0.01'], ['0.00']],
    ['ot_items_cantidad_check', crearOtItem, 'cantidad', ['0.00', '-1.00'], ['0.01']],
    ['ot_items_precio_unitario_check', crearOtItem, 'precioUnitario', ['-0.01'], ['0.00']],
  ] as const)('%s', async (constraint, crear, columna, invalidos, validos) => {
    for (const valor of invalidos) {
      await expect(errorSql(crear({ [columna]: valor }))).resolves.toEqual(check(constraint));
    }
    for (const valor of validos) {
      await expect(crear({ [columna]: valor })).resolves.toBeDefined();
    }
  });

  it('exige garantías positivas o ausentes en los ítems de OT', async () => {
    await expect(errorSql(crearOtItem({ garantiaMeses: 0 }))).resolves.toEqual(
      check('ot_items_garantia_meses_check'),
    );
    await expect(errorSql(crearOtItem({ garantiaKm: 0 }))).resolves.toEqual(
      check('ot_items_garantia_km_check'),
    );
    await expect(crearOtItem({ garantiaMeses: 12, garantiaKm: 10_000 })).resolves.toBeDefined();
    await expect(crearOtItem({ garantiaMeses: null, garantiaKm: null })).resolves.toBeDefined();
  });
});

describe('I10: los estados del presupuesto tienen sus fechas, en orden', () => {
  it.each([
    [
      'EMITIDO sin fecha de emisión',
      { estado: 'EMITIDO', validoHasta: '2030-01-08' },
      'ck_presupuesto_emitido',
    ],
    ['EMITIDO sin vigencia', { estado: 'EMITIDO', emitidoEn: dia(1) }, 'ck_presupuesto_emitido'],
    ['VENCIDO sin fechas', { estado: 'VENCIDO' }, 'ck_presupuesto_emitido'],
    ['APROBADO sin respuesta', { estado: 'APROBADO', ...EMITIDO }, 'ck_presupuesto_respondido'],
    [
      'RECHAZADO sin respondedor',
      { estado: 'RECHAZADO', ...EMITIDO, respondidoEn: dia(2) },
      'ck_presupuesto_respondido',
    ],
  ] as const)('rechaza un presupuesto %s', async (_caso, datos, constraint) => {
    await expect(errorSql(crearPresupuesto(datos))).resolves.toEqual(check(constraint));
  });

  it.each([
    'BORRADOR',
    'EMITIDO',
    'APROBADO',
    'APROBADO_PARCIAL',
    'RECHAZADO',
    'VENCIDO',
    'ANULADO',
  ] as const)('acepta un presupuesto %s con sus fechas', async (estado) => {
    await expect(crearPresupuesto(await camposDe(estado))).resolves.toBeDefined();
  });
});

describe('I11: la mano de obra no referencia un repuesto', () => {
  it.each([
    ['de presupuesto', crearItemPresupuesto, 'ck_item_repuesto'],
    ['de OT', crearOtItem, 'ck_ot_item_repuesto'],
  ] as const)('en un ítem %s', async (_donde, crear, constraint) => {
    const repuesto = await crearRepuesto();

    await expect(errorSql(crear({ tipo: 'MANO_OBRA', repuestoId: repuesto.id }))).resolves.toEqual(
      check(constraint),
    );
    await expect(crear({ tipo: 'MANO_OBRA', repuestoId: null })).resolves.toBeDefined();
    await expect(crear({ tipo: 'REPUESTO', repuestoId: repuesto.id })).resolves.toBeDefined();
    await expect(crear({ tipo: 'REPUESTO', repuestoId: null })).resolves.toBeDefined();
  });
});
