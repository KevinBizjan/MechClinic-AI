import type { BloqueoDTO, HorarioHabilDTO, PuestoDTO, TurnoAfectadoDTO, TurnoDTO } from '@taller/shared';
import type { TurnoDetallado } from './agenda.service';
import type { FilaBloqueo } from './bloqueos.repository';
import { normalizarHora } from './domain/horarios';
import type { FilaHorarioHabil } from './horarios-habiles.repository';
import type { FilaPuesto } from './puestos.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.

export const aPuestoDTO = (fila: FilaPuesto): PuestoDTO => ({
  id: fila.id,
  codigo: fila.codigo,
  nombre: fila.nombre,
  tipo: fila.tipo,
  orden: fila.orden,
  activo: fila.activo,
  creadoEn: fila.creadoEn.toISOString(),
  actualizadoEn: fila.actualizadoEn.toISOString(),
});

// La base devuelve `08:00:00`; el contrato y la pantalla trabajan con `08:00`.
export const aHorarioHabilDTO = (fila: FilaHorarioHabil): HorarioHabilDTO => ({
  id: fila.id,
  diaSemana: fila.diaSemana,
  horaDesde: normalizarHora(fila.horaDesde),
  horaHasta: normalizarHora(fila.horaHasta),
});

export const aBloqueoDTO = (fila: FilaBloqueo): BloqueoDTO => ({
  id: fila.id,
  puestoId: fila.puestoId,
  inicio: fila.rango.inicio.toISOString(),
  fin: fila.rango.fin.toISOString(),
  motivo: fila.motivo,
  creadoPor: fila.creadoPor,
  creadoEn: fila.creadoEn.toISOString(),
});

export const aTurnoAfectadoDTO = ({
  turno,
  puesto,
  vehiculo,
  cliente,
}: TurnoDetallado): TurnoAfectadoDTO => ({
  id: turno.id,
  estado: turno.estado,
  inicio: turno.rango.inicio.toISOString(),
  fin: turno.rango.fin.toISOString(),
  puesto,
  vehiculo,
  cliente,
});

export const aTurnoDTO = ({
  turno,
  puesto,
  subsistema,
  vehiculo,
  cliente,
  triaje,
}: TurnoDetallado): TurnoDTO => ({
  id: turno.id,
  estado: turno.estado,
  origen: turno.origen,
  inicio: turno.rango.inicio.toISOString(),
  fin: turno.rango.fin.toISOString(),
  motivo: turno.motivo,
  expiraEn: turno.expiraEn?.toISOString() ?? null,
  puesto,
  subsistema,
  vehiculo,
  cliente,
  triajeId: turno.triajeId,
  severidad: triaje?.severidad ?? null,
  confianza: triaje ? Number(triaje.confianza) : null,
  resumenTecnico: triaje?.resumenTecnico ?? null,
  creadoEn: turno.creadoEn.toISOString(),
  actualizadoEn: turno.actualizadoEn.toISOString(),
});
