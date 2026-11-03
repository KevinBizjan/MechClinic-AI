import type { IntervaloDTO } from '@taller/shared';
import type { IntervaloConReferencias } from './intervalos.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD.
export const aIntervaloDTO = ({
  intervalo,
  subsistema,
  repuesto,
}: IntervaloConReferencias): IntervaloDTO => ({
  id: intervalo.id,
  nombre: intervalo.nombre,
  subsistema,
  repuesto,
  intervaloKm: intervalo.intervaloKm,
  intervaloMeses: intervalo.intervaloMeses,
  activo: intervalo.activo,
});
