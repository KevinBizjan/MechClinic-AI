import type { Tx } from '../../../shared/types';
import { repuestos } from '../../schema';
import type { Generador } from './datos';

// Amplía el catálogo sólo para medir `GET /repuestos` con un volumen realista (no toca `seeds/catalogo.ts`,
// que sigue siendo la base de 15 ítems que usan las OTs de demo).
export const CANTIDAD_REPUESTOS_VOLUMEN = 800;

const PIEZAS = [
  'Amortiguador',
  'Rótula',
  'Buje de suspensión',
  'Disco de freno',
  'Pastilla de freno',
  'Cinta de freno',
  'Correa de accesorios',
  'Tensor de correa',
  'Polea',
  'Bomba de combustible',
  'Inyector',
  'Sensor de oxígeno',
  'Sensor de temperatura',
  'Bobina de encendido',
  'Cable de bujía',
  'Radiador',
  'Termostato',
  'Manguera',
  'Junta de culata',
  'Retén de cigüeñal',
  'Rodamiento de rueda',
  'Terminal de dirección',
  'Cremallera',
  'Embrague',
  'Volante motor',
  'Caja de cambios',
  'Diferencial',
  'Silenciador',
  'Catalizador',
  'Sonda lambda',
] as const;
const POSICIONES = ['delantero', 'trasero', 'izquierdo', 'derecho', 'superior', 'inferior'] as const;
const MARCAS = [
  'Bosch',
  'Mahle',
  'Gates',
  'Ate',
  'Sachs',
  'Monroe',
  'Moura',
  'Fremax',
  'Valeo',
  'NGK',
] as const;

const LOTE_REPUESTOS = Math.floor(65535 / 4); // codigo, descripcion, marca, precioReferencia

/** Fase propia (transacción aparte): catálogo ampliado, idempotente por rango de código (`VOL-00001..`). */
export async function sembrarCatalogoVolumen(tx: Tx, gen: Generador): Promise<void> {
  const filas = Array.from({ length: CANTIDAD_REPUESTOS_VOLUMEN }, (_, i) => {
    const pieza = gen.elegir(PIEZAS);
    const posicion = gen.booleano(0.5) ? ` ${gen.elegir(POSICIONES)}` : '';
    return {
      codigo: `VOL-${String(i + 1).padStart(5, '0')}`,
      descripcion: `${pieza}${posicion}`,
      marca: gen.elegir(MARCAS),
      precioReferencia: String(gen.entero(2000, 250_000)),
    };
  });
  for (let i = 0; i < filas.length; i += LOTE_REPUESTOS) {
    await tx
      .insert(repuestos)
      .values(filas.slice(i, i + LOTE_REPUESTOS))
      .onConflictDoNothing();
  }
}
