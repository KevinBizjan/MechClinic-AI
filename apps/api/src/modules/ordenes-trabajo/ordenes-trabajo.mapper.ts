import type { EstadoMotorDTO, OrdenTrabajoDetalleDTO, OrdenTrabajoDTO } from '@taller/shared';
import { evaluarLectura } from '@taller/shared';
import type { OrdenTrabajoConHistorial, OrdenTrabajoDetallada } from './ordenes-trabajo.service';
import type { FilaInspeccion } from './ot-inspecciones.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.

export const aOrdenTrabajoDTO = ({
  ot,
  vehiculo,
  cliente,
  estadoVisible,
  presupuestoVigenteId,
}: OrdenTrabajoDetallada): OrdenTrabajoDTO => ({
  id: ot.id,
  estado: ot.estado,
  estadoVisible,
  vehiculo,
  cliente,
  presupuestoVigenteId,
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

// "Dentro/Fuera de rango" se deriva con evaluarLectura, nunca se guarda (ADR-009, OT-7).
export const aEstadoMotorDTO = (fila: FilaInspeccion): EstadoMotorDTO => {
  const presionAceite = Number(fila.presionAceiteBar);
  const voltajeBateria = Number(fila.voltajeBateriaV);
  return {
    temperaturaRefrigerante: {
      valor: fila.temperaturaRefrigeranteC,
      enRango: evaluarLectura('temperaturaRefrigeranteC', fila.temperaturaRefrigeranteC),
    },
    presionAceite: { valor: presionAceite, enRango: evaluarLectura('presionAceiteBar', presionAceite) },
    voltajeBateria: { valor: voltajeBateria, enRango: evaluarLectura('voltajeBateriaV', voltajeBateria) },
    codigosObd: fila.codigosObd,
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
};

/** El CLIENTE no recibe `estadoMotor` en absoluto (OT-7): `estadoMotor === undefined` deja la clave fuera del JSON. */
export const aOrdenTrabajoDetalleDTO = (detalle: OrdenTrabajoConHistorial): OrdenTrabajoDetalleDTO => ({
  ...aOrdenTrabajoDTO(detalle),
  historialEstados: detalle.historial.map((fila) => ({
    estadoAnterior: fila.estadoAnterior,
    estadoNuevo: fila.estadoNuevo,
    usuarioId: fila.usuarioId,
    nota: fila.nota,
    creadoEn: fila.creadoEn.toISOString(),
  })),
  // undefined (CLIENTE) y null (sin cargar) se pasan tal cual; una fila cargada se convierte a DTO.
  estadoMotor: detalle.estadoMotor ? aEstadoMotorDTO(detalle.estadoMotor) : detalle.estadoMotor,
});
