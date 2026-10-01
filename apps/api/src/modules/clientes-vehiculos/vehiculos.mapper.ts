import type { VehiculoDTO } from '@taller/shared';
import type { TitularidadConCliente } from './titularidades.repository';
import type { FichaVehiculo } from './vehiculos.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
export function aVehiculoDTO({
  vehiculo,
  titular,
  historialTitularidad = [],
}: FichaVehiculo & { historialTitularidad?: TitularidadConCliente[] }): VehiculoDTO {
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
    // Vacío salvo en la ficha técnica (fichaTecnicaPorId/Patente), que sí la calcula.
    historialTitularidad: historialTitularidad.map((t) => ({
      clienteId: t.clienteId,
      nombre: t.nombre,
      apellido: t.apellido,
      desde: t.desde,
      hasta: t.hasta,
    })),
    creadoEn: vehiculo.creadoEn.toISOString(),
    actualizadoEn: vehiculo.actualizadoEn.toISOString(),
  };
}
