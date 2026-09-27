import {
  type EmpleadoAltaInput,
  type EmpleadoEdicionInput,
  empleadoCreadoSchema,
  empleadoSchema,
  paginaEmpleadosSchema,
  passwordTemporalSchema,
  type RolEmpleado,
} from '@taller/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks del módulo usuarios (docs/02 §12). Cada mutación invalida la lista: la fuente de verdad es la API.

export interface FiltrosEmpleados {
  q: string;
  rol: RolEmpleado | null;
  page: number;
}

export const TAMANIO_PAGINA = 20;

const claves = {
  todas: ['usuarios'] as const,
  lista: (filtros: FiltrosEmpleados) => ['usuarios', 'lista', filtros] as const,
};

export function useEmpleados(filtros: FiltrosEmpleados) {
  return useQuery({
    queryKey: claves.lista(filtros),
    queryFn: () => {
      const parametros = new URLSearchParams({
        page: String(filtros.page),
        pageSize: String(TAMANIO_PAGINA),
      });
      if (filtros.q) parametros.set('q', filtros.q);
      if (filtros.rol) parametros.set('rol', filtros.rol);
      return http(`/usuarios?${parametros}`, { schema: paginaEmpleadosSchema });
    },
    // Al cambiar de página o de filtro la tabla muestra los datos anteriores hasta que llegan los nuevos.
    placeholderData: keepPreviousData,
  });
}

function useInvalidarUsuarios() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: claves.todas });
}

export function useCrearEmpleado() {
  const invalidar = useInvalidarUsuarios();
  return useMutation({
    mutationFn: (datos: EmpleadoAltaInput) =>
      http('/usuarios', { method: 'POST', body: datos, schema: empleadoCreadoSchema }),
    onSuccess: invalidar,
  });
}

export function useEditarEmpleado() {
  const invalidar = useInvalidarUsuarios();
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: EmpleadoEdicionInput }) =>
      http(`/usuarios/${id}`, { method: 'PATCH', body: cambios, schema: empleadoSchema }),
    onSuccess: invalidar,
  });
}

export function useCambiarActivo() {
  const invalidar = useInvalidarUsuarios();
  return useMutation({
    mutationFn: ({ id, activo }: { id: number; activo: boolean }) =>
      http(`/usuarios/${id}/${activo ? 'reactivar' : 'desactivar'}`, {
        method: 'POST',
        schema: empleadoSchema,
      }),
    onSuccess: invalidar,
  });
}

export function useRestablecerPassword() {
  return useMutation({
    mutationFn: (id: number) =>
      http(`/usuarios/${id}/restablecer-password`, { method: 'POST', schema: passwordTemporalSchema }),
  });
}
