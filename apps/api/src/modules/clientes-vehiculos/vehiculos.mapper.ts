import type { VehiculoDTO } from '@taller/shared';
import type { FichaVehiculo } from './vehiculos.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
export function aVehiculoDTO({ vehiculo, titular }: FichaVehiculo): VehiculoDTO {
  return {
    id: vehiculo.id,
    patente: vehiculo.patente,
    vin: vehiculo.vin,
    nroMotor: vehiculo.nroMotor,
    marca: vehiculo.marca,
    modelo: vehiculo.modelo,
    anio: vehiculo.anio,
    titular,
    // Hasta M5 (OTs) no hay de dónde derivarlos: MAX(km_ingreso) y el resumen de entregas quedan vacíos.
    kmActual: null,
    resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
    creadoEn: vehiculo.creadoEn.toISOString(),
    actualizadoEn: vehiculo.actualizadoEn.toISOString(),
  };
}
