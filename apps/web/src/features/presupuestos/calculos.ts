import type { RenglonPresupuestoDTO, TotalesPresupuestoDTO } from '@taller/shared';
import { sumarMontos } from '@/lib/dinero';

/**
 * Vista previa de totales calculada en el frontend (docs/02 §12 "Totales del presupuesto en el editor"; PR-5):
 * la misma fórmula de `v_presupuesto_totales` (docs/03 §4), aplicada a los renglones que ya devolvió la API.
 * El valor autoritativo —el que se emite y se cobra— siempre es el que la API calculó.
 */
export function calcularTotales(renglones: RenglonPresupuestoDTO[]): TotalesPresupuestoDTO {
  const items = renglones.flatMap((renglon) =>
    renglon.items.map((item) => ({ ...item, criticidad: renglon.criticidad, decision: renglon.decision })),
  );
  const subtotalesDe = (filtro: (item: (typeof items)[number]) => boolean) =>
    sumarMontos(items.filter(filtro).map((item) => item.subtotal));

  return {
    totalGeneral: subtotalesDe(() => true),
    totalRojo: subtotalesDe((item) => item.criticidad === 'ROJO'),
    totalAmarillo: subtotalesDe((item) => item.criticidad === 'AMARILLO'),
    totalVerde: subtotalesDe((item) => item.criticidad === 'VERDE'),
    totalRepuestos: subtotalesDe((item) => item.tipo === 'REPUESTO'),
    totalManoObra: subtotalesDe((item) => item.tipo === 'MANO_OBRA'),
    totalAprobado: subtotalesDe((item) => item.decision === 'APROBADO'),
  };
}

/** Subtotal de un solo renglón (cabecera de `RenglonCard`): la suma de sus propios ítems. */
export const calcularSubtotalRenglon = (renglon: RenglonPresupuestoDTO): string =>
  sumarMontos(renglon.items.map((item) => item.subtotal));
