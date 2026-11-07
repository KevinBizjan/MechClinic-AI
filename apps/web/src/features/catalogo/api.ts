import {
  configuracionSchema,
  type IntervaloAltaInput,
  type IntervaloEdicionInput,
  intervaloSchema,
  intervalosSchema,
  paginaRepuestosSchema,
  subsistemasSchema,
} from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks de catálogo y configuración (docs/02 §12): tarifa vigente y búsqueda de repuestos para el editor de
// presupuesto (M5-P7).

const claves = {
  configuracion: ['catalogo', 'configuracion'] as const,
  repuestos: (q: string) => ['catalogo', 'repuestos', q] as const,
};

/** `tarifaHoraManoObra` vigente (PR-4): el staff ve la fila completa (`configuracionSchema`). */
export const useConfiguracion = () =>
  useQuery({
    queryKey: claves.configuracion,
    queryFn: () => http('/configuracion', { schema: configuracionSchema }),
    staleTime: 5 * 60_000,
  });

/** Buscador del catálogo de repuestos activos; sin texto no pide nada. Paginado (M9-P2): el tamaño de página
 * por defecto alcanza, es un combobox de búsqueda, no un listado completo. */
export const useBuscarRepuestos = (q: string) =>
  useQuery({
    queryKey: claves.repuestos(q),
    queryFn: async () => {
      const parametros = new URLSearchParams({ activo: 'true', q });
      const pagina = await http(`/repuestos?${parametros}`, { schema: paginaRepuestosSchema });
      return pagina.data;
    },
    enabled: q.trim().length > 1,
  });

// --- Intervalos de mantenimiento (M6-P7, docs/requisitos/03 H-5): catálogo del ADMIN ---

export interface FiltrosIntervalos {
  q: string;
  subsistemaId: number | null;
}

const clavesIntervalos = {
  todos: ['catalogo', 'intervalos'] as const,
  lista: (filtros: FiltrosIntervalos) => ['catalogo', 'intervalos', filtros] as const,
};

export const useIntervalos = (filtros: FiltrosIntervalos) =>
  useQuery({
    queryKey: clavesIntervalos.lista(filtros),
    queryFn: () => {
      const parametros = new URLSearchParams();
      if (filtros.q) parametros.set('q', filtros.q);
      if (filtros.subsistemaId !== null) parametros.set('subsistemaId', String(filtros.subsistemaId));
      const consulta = parametros.toString();
      return http(`/intervalos-mantenimiento${consulta ? `?${consulta}` : ''}`, { schema: intervalosSchema });
    },
  });

const subsistemasListaSchema = subsistemasSchema;
export const useSubsistemas = () =>
  useQuery({
    queryKey: ['catalogo', 'subsistemas'] as const,
    queryFn: () => http('/subsistemas', { schema: subsistemasListaSchema }),
    staleTime: 10 * 60_000,
  });

/** Los repuestos activos, para vincularlos a un intervalo (match exacto). `pageSize=500` (el techo de esta
 * ruta, M9-P2): esta pantalla necesita el catálogo completo para el selector, no una página de búsqueda. */
export const useRepuestosActivos = () =>
  useQuery({
    queryKey: ['catalogo', 'repuestos', 'activos'] as const,
    queryFn: async () => {
      const pagina = await http('/repuestos?activo=true&pageSize=500', { schema: paginaRepuestosSchema });
      return pagina.data;
    },
    staleTime: 5 * 60_000,
  });

export function useCrearIntervalo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: IntervaloAltaInput) =>
      http('/intervalos-mantenimiento', { method: 'POST', body: datos, schema: intervaloSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: clavesIntervalos.todos }),
  });
}

export function useEditarIntervalo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: IntervaloEdicionInput }) =>
      http(`/intervalos-mantenimiento/${id}`, { method: 'PATCH', body: cambios, schema: intervaloSchema }),
    // Un intervalo desactivado cambia lo que calcula "próximos servicios" del historial.
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: clavesIntervalos.todos });
      queryClient.invalidateQueries({ queryKey: ['historial'] });
    },
  });
}
