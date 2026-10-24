import type { OrdenTrabajoDetalleDTO, OrdenTrabajoDTO } from '@taller/shared';
import type { OrdenTrabajoConHistorial, OrdenTrabajoDetallada } from './ordenes-trabajo.service';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.

export const aOrdenTrabajoDTO = ({
  ot,
  vehiculo,
  cliente,
  estadoVisible,
}: OrdenTrabajoDetallada): OrdenTrabajoDTO => ({
  id: ot.id,
  estado: ot.estado,
  estadoVisible,
  vehiculo,
  cliente,
  turnoId: ot.turnoId,
  mecanicoId: ot.mecanicoId,
  kmIngreso: ot.kmIngreso,
  motivoIngreso: ot.motivoIngreso,
  diagnostico: ot.diagnostico,
  observaciones: ot.observaciones,
  ingresadoEn: ot.ingresadoEn.toISOString(),
  finalizadoEn: ot.finalizadoEn?.toISOString() ?? null,
  entregadoEn: ot.entregadoEn?.toISOString() ?? null,
  creadoPor: ot.creadoPor,
  creadoEn: ot.creadoEn.toISOString(),
  actualizadoEn: ot.actualizadoEn.toISOString(),
});

export const aOrdenTrabajoDetalleDTO = (detalle: OrdenTrabajoConHistorial): OrdenTrabajoDetalleDTO => ({
  ...aOrdenTrabajoDTO(detalle),
  historialEstados: detalle.historial.map((fila) => ({
    estadoAnterior: fila.estadoAnterior,
    estadoNuevo: fila.estadoNuevo,
    usuarioId: fila.usuarioId,
    nota: fila.nota,
    creadoEn: fila.creadoEn.toISOString(),
  })),
});
