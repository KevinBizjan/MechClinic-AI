import type { ConfiguracionDTO, ConfiguracionPublicaDTO, RolUsuario } from '@taller/shared';
import type { FilaConfiguracion } from './configuracion.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
const aConfiguracionPublicaDTO = (fila: FilaConfiguracion): ConfiguracionPublicaDTO => ({
  nombreTaller: fila.nombreTaller,
  telefonoContacto: fila.telefonoContacto,
  zonaHoraria: fila.zonaHoraria,
  granularidadTurnoMin: fila.granularidadTurnoMin,
  anticipacionMinimaMin: fila.anticipacionMinimaMin,
  horizonteAgendaDias: fila.horizonteAgendaDias,
});

/** El staff ve toda la fila; un CLIENTE sólo lo que le afecta (sin tarifa ni validez de presupuestos). */
export function aConfiguracionDTO(
  fila: FilaConfiguracion,
  rol: RolUsuario,
): ConfiguracionDTO | ConfiguracionPublicaDTO {
  if (rol === 'CLIENTE') return aConfiguracionPublicaDTO(fila);
  return {
    ...aConfiguracionPublicaDTO(fila),
    horasExpiracionPrereserva: fila.horasExpiracionPrereserva,
    diasValidezPresupuesto: fila.diasValidezPresupuesto,
    tarifaHoraManoObra: fila.tarifaHoraManoObra,
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
}
