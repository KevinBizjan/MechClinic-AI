import type {
  GarantiaDTO,
  HistorialVehiculoDTO,
  ItemHistorialDTO,
  ProximosServiciosDTO,
  ServicioHistorialDTO,
} from '@taller/shared';
import { aAdjuntoDTO, aNotaCorreccionDTO } from '../ordenes-trabajo/ot-items.mapper';
import type { GarantiaEvaluada } from './domain/garantias';
import type {
  HistorialVehiculo,
  ItemHistorial,
  ProximosServicios,
  ServicioHistorial,
} from './historial.service';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.

const aGarantiaDTO = (garantia: GarantiaEvaluada): GarantiaDTO => ({
  meses: garantia.meses,
  km: garantia.km,
  venceEl: garantia.venceEl,
  venceKm: garantia.venceKm,
  estado: garantia.estado,
});

const aItemHistorialDTO = (item: ItemHistorial): ItemHistorialDTO => ({
  id: item.id,
  tipo: item.tipo,
  descripcion: item.descripcion,
  cantidad: item.cantidad,
  repuestoId: item.repuestoId,
  garantia: item.garantia && aGarantiaDTO(item.garantia),
  adjuntos: item.adjuntos.map(aAdjuntoDTO),
  notasCorreccion: item.notasCorreccion.map(aNotaCorreccionDTO),
});

const aServicioDTO = (servicio: ServicioHistorial): ServicioHistorialDTO => ({
  otId: servicio.ot.id,
  ingresadoEn: servicio.ot.ingresadoEn.toISOString(),
  entregadoEn: servicio.ot.entregadoEn.toISOString(),
  kmIngreso: servicio.ot.kmIngreso,
  motivoIngreso: servicio.ot.motivoIngreso,
  diagnostico: servicio.ot.diagnostico,
  observaciones: servicio.ot.observaciones,
  responsable: servicio.responsable && {
    id: servicio.responsable.id,
    nombre: servicio.responsable.nombre,
    apellido: servicio.responsable.apellido,
  },
  trabajos: servicio.trabajos.map(({ subsistema, items }) => ({
    subsistema,
    items: items.map(aItemHistorialDTO),
  })),
  garantia: servicio.garantia,
  totalAdjuntos: servicio.totalAdjuntos,
});

export const aHistorialVehiculoDTO = (historial: HistorialVehiculo): HistorialVehiculoDTO => ({
  vehiculo: historial.vehiculo,
  titular: historial.titular,
  kmActual: historial.kmActual,
  servicios: historial.servicios.map(aServicioDTO),
});

export const aProximosServiciosDTO = ({ kmActual, servicios }: ProximosServicios): ProximosServiciosDTO => ({
  kmActual,
  servicios: servicios.map((servicio) => ({
    intervaloId: servicio.intervaloId,
    nombre: servicio.nombre,
    subsistema: servicio.subsistema,
    exacto: servicio.exacto,
    nuncaRegistrado: servicio.nuncaRegistrado,
    ultimoKm: servicio.ultimoKm,
    ultimaFecha: servicio.ultimaFecha,
    proximoKm: servicio.proximoKm,
    proximaFecha: servicio.proximaFecha,
    faltanKm: servicio.faltanKm,
    faltanDias: servicio.faltanDias,
    vencido: servicio.vencido,
    progreso: servicio.progreso,
  })),
});
