import {
  configuracionSchema,
  type IntervaloAltaInput,
  type IntervaloEdicionInput,
  intervaloSchema,
  intervalosSchema,
  repuestoSchema,
  subsistemasSchema,
} from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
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

const listaRepuestosSchema = z.array(repuestoSchema);

/** Buscador del catálogo de repuestos activos; sin texto no pide nada. */
export const useBuscarRepuestos = (q: string) =>
  useQuery({
    queryKey: claves.repuestos(q),
    queryFn: () => {
      const parametros = new URLSearchParams({ activo: 'true', q });
      return http(`/repuestos?${parametros}`, { schema: listaRepuestosSchema });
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

/** Los repuestos activos, para vincularlos a un intervalo (match exacto). */
export const useRepuestosActivos = () =>
  useQuery({
    queryKey: ['catalogo', 'repuestos', 'activos'] as const,
    queryFn: () => http('/repuestos?activo=true', { schema: listaRepuestosSchema }),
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
