import { configuracionSchema, repuestoSchema } from '@taller/shared';
import { useQuery } from '@tanstack/react-query';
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
