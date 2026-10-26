import type { RepuestoDTO } from '@taller/shared';
import type { FilaRepuesto } from './repuestos.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
export const aRepuestoDTO = (fila: FilaRepuesto): RepuestoDTO => ({
  id: fila.id,
  codigo: fila.codigo,
  descripcion: fila.descripcion,
  marca: fila.marca,
  precioReferencia: fila.precioReferencia,
  activo: fila.activo,
  creadoEn: fila.creadoEn.toISOString(),
  actualizadoEn: fila.actualizadoEn.toISOString(),
});
