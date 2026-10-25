import {
  type TransferenciaInput,
  type VehiculoAltaInput,
  type VehiculoEdicionInput,
  vehiculoSchema,
} from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks del módulo vehículos (docs/02 §12). Cada mutación invalida el vehículo y, porque la ficha de un
// cliente lista los suyos, también la lista de clientes.

const claves = {
  todos: ['vehiculos'] as const,
  detalle: (id: number) => ['vehiculos', 'detalle', id] as const,
};

export function useVehiculo(id: number) {
  return useQuery({
    queryKey: claves.detalle(id),
    queryFn: () => http(`/vehiculos/${id}`, { schema: vehiculoSchema }),
  });
}

function useInvalidarVehiculos() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: claves.todos });
    queryClient.invalidateQueries({ queryKey: ['clientes'] });
  };
}

/** Buscador global del header (M3-P5): no se cachea, es una búsqueda puntual. */
export function useBuscarVehiculoPorPatente() {
  return useMutation({
    mutationFn: (patente: string) =>
      http(`/vehiculos?patente=${encodeURIComponent(patente)}`, { schema: vehiculoSchema }),
  });
}

/** Búsqueda en vivo por patente (dialogos/recepcion-por-patente.png, M5-P6): `habilitada` sólo con una patente válida. */
export function useVehiculoPorPatente(patente: string, habilitada: boolean) {
  return useQuery({
    queryKey: ['vehiculos', 'por-patente', patente],
    queryFn: () => http(`/vehiculos?patente=${encodeURIComponent(patente)}`, { schema: vehiculoSchema }),
    enabled: habilitada,
    retry: false,
  });
}

export function useCrearVehiculo() {
  const invalidar = useInvalidarVehiculos();
  return useMutation({
    mutationFn: (datos: VehiculoAltaInput) =>
      http('/vehiculos', { method: 'POST', body: datos, schema: vehiculoSchema }),
    onSuccess: invalidar,
  });
}

export function useEditarVehiculo() {
  const invalidar = useInvalidarVehiculos();
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: VehiculoEdicionInput }) =>
      http(`/vehiculos/${id}`, { method: 'PATCH', body: cambios, schema: vehiculoSchema }),
    onSuccess: invalidar,
  });
}

export function useTransferirVehiculo() {
  const invalidar = useInvalidarVehiculos();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: TransferenciaInput }) =>
      http(`/vehiculos/${id}/transferir`, { method: 'POST', body: datos, schema: vehiculoSchema }),
    onSuccess: invalidar,
  });
}
