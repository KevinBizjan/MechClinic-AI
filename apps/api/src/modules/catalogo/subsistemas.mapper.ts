import type { SubsistemaDTO } from '@taller/shared';
import type { FilaSubsistema } from './subsistemas.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
export const aSubsistemaDTO = (fila: FilaSubsistema): SubsistemaDTO => ({
  id: fila.id,
  codigo: fila.codigo,
  nombre: fila.nombre,
  descripcion: fila.descripcion,
  duracionEstimadaMin: fila.duracionEstimadaMin,
});
