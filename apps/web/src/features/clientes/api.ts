import {
  type AccesoWebInput,
  type ClienteAltaInput,
  type ClienteEdicionInput,
  clienteAccesoWebCreadoSchema,
  clienteSchema,
  paginaClientesSchema,
  vehiculosDeClienteSchema,
} from '@taller/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks del módulo clientes (docs/02 §12). Cada mutación invalida la lista y la ficha afectada.

export interface FiltrosClientes {
  q: string;
  page: number;
}

export const TAMANIO_PAGINA = 20;

const claves = {
  todas: ['clientes'] as const,
  lista: (filtros: FiltrosClientes) => ['clientes', 'lista', filtros] as const,
  detalle: (id: number) => ['clientes', 'detalle', id] as const,
  vehiculos: (id: number) => ['clientes', 'vehiculos', id] as const,
};

/** `habilitada: false` no pide nada: para un buscador que todavía no tiene qué buscar. */
export function useClientes(filtros: FiltrosClientes, { habilitada = true } = {}) {
  return useQuery({
    enabled: habilitada,
    queryKey: claves.lista(filtros),
    queryFn: () => {
      const parametros = new URLSearchParams({
        page: String(filtros.page),
        pageSize: String(TAMANIO_PAGINA),
      });
      if (filtros.q) parametros.set('q', filtros.q);
      return http(`/clientes?${parametros}`, { schema: paginaClientesSchema });
    },
    placeholderData: keepPreviousData,
  });
}

export function useCliente(id: number | null) {
  return useQuery({
    queryKey: claves.detalle(id ?? -1),
    queryFn: () => http(`/clientes/${id}`, { schema: clienteSchema }),
    enabled: id !== null,
  });
}

export function useVehiculosDeCliente(id: number | null) {
  return useQuery({
    queryKey: claves.vehiculos(id ?? -1),
    queryFn: () => http(`/clientes/${id}/vehiculos`, { schema: vehiculosDeClienteSchema }),
    enabled: id !== null,
  });
}

function useInvalidarClientes() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: claves.todas });
}

export function useCrearCliente() {
  const invalidar = useInvalidarClientes();
  return useMutation({
    mutationFn: (datos: ClienteAltaInput) =>
      http('/clientes', { method: 'POST', body: datos, schema: clienteSchema }),
    onSuccess: invalidar,
  });
}

export function useEditarCliente() {
  const invalidar = useInvalidarClientes();
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: ClienteEdicionInput }) =>
      http(`/clientes/${id}`, { method: 'PATCH', body: cambios, schema: clienteSchema }),
    onSuccess: invalidar,
  });
}

export function useHabilitarAccesoWeb() {
  const invalidar = useInvalidarClientes();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: AccesoWebInput }) =>
      http(`/clientes/${id}/acceso-web`, {
        method: 'POST',
        body: datos,
        schema: clienteAccesoWebCreadoSchema,
      }),
    onSuccess: invalidar,
  });
}
