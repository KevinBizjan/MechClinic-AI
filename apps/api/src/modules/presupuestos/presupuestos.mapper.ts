import type {
  ItemPresupuestoDTO,
  PresupuestoDetalleDTO,
  PresupuestoDTO,
  RenglonPresupuestoDTO,
} from '@taller/shared';
import type { FilaItemPresupuesto } from './items.repository';
import type { FilaPresupuesto } from './presupuestos.repository';
import type { PresupuestoConDetalle, RenglonConItems } from './presupuestos.service';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.

export const aPresupuestoDTO = (fila: FilaPresupuesto): PresupuestoDTO => ({
  id: fila.id,
  otId: fila.otId,
  mecanicoId: fila.mecanicoId,
  estado: fila.estado,
  observaciones: fila.observaciones,
  emitidoEn: fila.emitidoEn?.toISOString() ?? null,
  validoHasta: fila.validoHasta,
  respondidoEn: fila.respondidoEn?.toISOString() ?? null,
  respondidoPor: fila.respondidoPor,
  creadoEn: fila.creadoEn.toISOString(),
  actualizadoEn: fila.actualizadoEn.toISOString(),
});

export const aItemDTO = (fila: FilaItemPresupuesto): ItemPresupuestoDTO => ({
  id: fila.id,
  tipo: fila.tipo,
  repuestoId: fila.repuestoId,
  descripcion: fila.descripcion,
  cantidad: fila.cantidad,
  precioUnitario: fila.precioUnitario,
  // Columna generada (cantidad × precio_unitario, I8); nunca es null en la práctica.
  subtotal: fila.subtotal ?? '0.00',
});

export const aRenglonDTO = ({ renglon, items }: RenglonConItems): RenglonPresupuestoDTO => ({
  id: renglon.id,
  orden: renglon.orden,
  descripcion: renglon.descripcion,
  subsistemaId: renglon.subsistemaId,
  criticidad: renglon.criticidad,
  decision: renglon.decision,
  items: items.map(aItemDTO),
});

export const aPresupuestoDetalleDTO = (detalle: PresupuestoConDetalle): PresupuestoDetalleDTO => ({
  ...aPresupuestoDTO(detalle.presupuesto),
  renglones: detalle.renglones.map(aRenglonDTO),
  totales: detalle.totales,
});
