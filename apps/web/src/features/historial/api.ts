import {
  historialVehiculoSchema,
  type NotaCorreccionAlta,
  notaCorreccionSchema,
  proximosServiciosSchema,
} from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { descargarBlobComoArchivo } from '@/lib/descargas';
import { descargarArchivo, http } from '@/lib/http';

// Hooks del historial clínico (M6-P6, docs/02 §12): cronología, próximos servicios, PDF y notas de corrección.

const claves = {
  historial: (vehiculoId: number) => ['historial', vehiculoId] as const,
  proximos: (vehiculoId: number) => ['historial', vehiculoId, 'proximos-servicios'] as const,
};

/** Las URLs firmadas de las fotos duran 5 minutos: pasado ese tiempo la lista se vuelve a pedir. */
const VIDA_DE_LAS_URLS_MS = 4 * 60_000;

export const useHistorialVehiculo = (vehiculoId: number) =>
  useQuery({
    queryKey: claves.historial(vehiculoId),
    queryFn: () => http(`/vehiculos/${vehiculoId}/historial`, { schema: historialVehiculoSchema }),
    staleTime: VIDA_DE_LAS_URLS_MS,
  });

export const useProximosServicios = (vehiculoId: number) =>
  useQuery({
    queryKey: claves.proximos(vehiculoId),
    queryFn: () => http(`/vehiculos/${vehiculoId}/proximos-servicios`, { schema: proximosServiciosSchema }),
  });

/** PDF del historial (`GET /vehiculos/:id/historial.pdf`): con el mismo filtro por rol que la pantalla. */
export function useDescargarHistorialPdf() {
  return useMutation({
    mutationFn: async ({ vehiculoId, patente }: { vehiculoId: number; patente: string }) => {
      const blob = await descargarArchivo(`/vehiculos/${vehiculoId}/historial.pdf`);
      descargarBlobComoArchivo(blob, `historial-${patente}.pdf`);
    },
  });
}

/** Nota de corrección posterior a la entrega (ADMIN, H-3): se suma junto al original, nunca lo reemplaza. */
export function useAgregarNotaCorreccion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ otId, itemId, datos }: { otId: number; itemId: number; datos: NotaCorreccionAlta }) =>
      http(`/ordenes-trabajo/${otId}/items/${itemId}/notas-correccion`, {
        method: 'POST',
        body: datos,
        schema: notaCorreccionSchema,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['historial'] }),
  });
}
