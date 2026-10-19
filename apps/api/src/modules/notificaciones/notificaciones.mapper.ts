import type { NotificacionDTO } from '@taller/shared';
import type { FilaNotificacion } from './notificaciones.repository';

// Campos elegidos uno por uno: nunca se devuelve una fila cruda de la BD (la fila trae el `usuarioId`).
export const aNotificacionDTO = (fila: FilaNotificacion): NotificacionDTO => ({
  id: fila.id,
  tipo: fila.tipo,
  titulo: fila.titulo,
  cuerpo: fila.cuerpo,
  ruta: fila.ruta,
  leidaEn: fila.leidaEn?.toISOString() ?? null,
  creadoEn: fila.creadoEn.toISOString(),
});
