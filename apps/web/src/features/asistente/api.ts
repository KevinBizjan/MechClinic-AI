import {
  type ConversacionConsultaDTO,
  type ConversacionTriajeDTO,
  conversacionConsultaSchema,
  conversacionTriajeSchema,
  type MensajeConsultaInput,
  type MensajeTriajeInput,
} from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorApi, http } from '@/lib/http';

// Hooks del asistente de triaje (M7-P5/P6/P7, docs/02 §12): iniciar, mandar un mensaje y reservar horario.

const claves = {
  conversacion: (id: number | null) => ['asistente', 'conversacion', id] as const,
  consulta: (id: number | null) => ['asistente', 'consulta', id] as const,
};

export function useIniciarTriaje() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => http('/triaje/conversaciones', { method: 'POST', schema: conversacionTriajeSchema }),
    onSuccess: (conversacion) => {
      queryClient.setQueryData(claves.conversacion(conversacion.id), conversacion);
    },
  });
}

export const useConversacionTriaje = (id: number | null) =>
  useQuery({
    queryKey: claves.conversacion(id),
    queryFn: () => http(`/triaje/conversaciones/${id}`, { schema: conversacionTriajeSchema }),
    enabled: id !== null,
  });

export function useMandarMensajeTriaje(id: number | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: MensajeTriajeInput) =>
      http(`/triaje/conversaciones/${id}/mensajes`, {
        method: 'POST',
        body: datos,
        schema: conversacionTriajeSchema,
      }),
    onSuccess: (conversacion: ConversacionTriajeDTO) => {
      queryClient.setQueryData(claves.conversacion(conversacion.id), conversacion);
    },
  });
}

export function useReservarTriaje(id: number | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (inicio: string) =>
      http(`/triaje/conversaciones/${id}/reserva`, {
        method: 'POST',
        body: { inicio },
        schema: conversacionTriajeSchema,
      }),
    onSuccess: (conversacion: ConversacionTriajeDTO) => {
      queryClient.setQueryData(claves.conversacion(conversacion.id), conversacion);
    },
    onError: (error) => {
      // El horario se ocupó entre que se ofreció y que se eligió: se piden horarios nuevos sin llamar al LLM
      // de nuevo (docs/04 §9), simplemente releyendo la conversación.
      if (error instanceof ErrorApi && (error.status === 409 || error.code === 'HORARIO_NO_OFRECIDO')) {
        queryClient.invalidateQueries({ queryKey: claves.conversacion(id) });
      }
    },
  });
}

// Hooks del asistente de consulta (M8-P3, docs/requisitos/04): iniciar y mandar un mensaje. Sólo lectura:
// a diferencia del triaje, nunca reserva nada.

export function useIniciarConsulta() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vehiculoId?: number) =>
      http('/asistente/consultas', {
        method: 'POST',
        body: { vehiculoId },
        schema: conversacionConsultaSchema,
      }),
    onSuccess: (conversacion) => {
      queryClient.setQueryData(claves.consulta(conversacion.id), conversacion);
    },
  });
}

export const useConversacionConsulta = (id: number | null) =>
  useQuery({
    queryKey: claves.consulta(id),
    queryFn: () => http(`/asistente/consultas/${id}`, { schema: conversacionConsultaSchema }),
    enabled: id !== null,
  });

export function useMandarMensajeConsulta(id: number | null) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: MensajeConsultaInput) =>
      http(`/asistente/consultas/${id}/mensajes`, {
        method: 'POST',
        body: datos,
        schema: conversacionConsultaSchema,
      }),
    onSuccess: (conversacion: ConversacionConsultaDTO) => {
      queryClient.setQueryData(claves.consulta(conversacion.id), conversacion);
    },
  });
}
