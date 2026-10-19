import { lecturaMasivaSchema, notificacionSchema, paginaNotificacionesSchema } from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Notificaciones in-app (M4-P8, docs/02 §10.2). La campana y la pantalla de avisos comparten una sola consulta.

/** Cada cuánto se vuelve a pedir la lista (docs/plan/M4-agenda.md, M4-P8); la pantalla lo dice: "se actualiza cada 60 segundos". */
export const REFRESCO_DE_AVISOS_SEGUNDOS = 60;

const claves = {
  todas: ['notificaciones'] as const,
  lista: ['notificaciones', 'lista'] as const,
};

export const useNotificaciones = () =>
  useQuery({
    queryKey: claves.lista,
    queryFn: () => http('/notificaciones?pageSize=20', { schema: paginaNotificacionesSchema }),
    refetchInterval: REFRESCO_DE_AVISOS_SEGUNDOS * 1000,
  });

export function useLeerNotificacion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) =>
      http(`/notificaciones/${id}/leer`, { method: 'POST', schema: notificacionSchema }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: claves.todas }),
  });
}

export function useLeerTodasLasNotificaciones() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => http('/notificaciones/leer-todas', { method: 'POST', schema: lecturaMasivaSchema }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: claves.todas }),
  });
}
