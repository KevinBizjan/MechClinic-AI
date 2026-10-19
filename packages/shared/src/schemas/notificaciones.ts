import { z } from 'zod';
import { paginacionQuerySchema } from './comun';

// Contrato de las notificaciones in-app (M4-P5, docs/03 §3 sección 10): la campana del header consulta cada 60 s.

/** `GET /notificaciones`: las del usuario autenticado, de la más nueva a la más vieja. */
export const listarNotificacionesQuerySchema = paginacionQuerySchema.extend({
  soloNoLeidas: z
    .enum(['true', 'false'])
    .transform((valor) => valor === 'true')
    .default(false),
});
export type ListarNotificacionesQuery = z.output<typeof listarNotificacionesQuerySchema>;

export const notificacionSchema = z.object({
  id: z.number().int(),
  /** Tipo del evento de dominio que la originó (`turno.confirmado`). */
  tipo: z.string(),
  titulo: z.string(),
  cuerpo: z.string(),
  /** Ruta interna de la SPA a la que lleva (`/cliente/turnos`). */
  ruta: z.string().nullable(),
  /** `null`: sin leer. */
  leidaEn: z.iso.datetime({ offset: true }).nullable(),
  creadoEn: z.iso.datetime({ offset: true }),
});
export type NotificacionDTO = z.infer<typeof notificacionSchema>;

/** Como `paginado`, más el contador de no leídas que muestra la campana. */
export const paginaNotificacionesSchema = z.object({
  data: z.array(notificacionSchema),
  meta: z.object({
    page: z.number().int(),
    pageSize: z.number().int(),
    total: z.number().int(),
    noLeidas: z.number().int(),
  }),
});
export type PaginaNotificacionesDTO = z.infer<typeof paginaNotificacionesSchema>;

/** `POST /notificaciones/leer-todas`: cuántas estaban sin leer. */
export const lecturaMasivaSchema = z.object({ marcadas: z.number().int() });
export type LecturaMasivaDTO = z.infer<typeof lecturaMasivaSchema>;
