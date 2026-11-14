import { presupuestoDetalleSchema } from '@taller/shared';
import { useQueries } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Panel de inicio (M2-P4, M3-P6): no hay endpoint de resumen; se arma con las listas que ya existen
// (pre-reservas, tablero de OTs) y el detalle de los presupuestos emitidos, que trae los totales por criticidad.

/**
 * Los presupuestos emitidos que esperan respuesta, a partir de sus ids. Comparte la clave con `usePresupuesto`,
 * así que si el taller ya abrió uno no se vuelve a pedir.
 */
export const usePresupuestosEnEspera = (ids: readonly number[]) =>
  useQueries({
    queries: ids.map((id) => ({
      queryKey: ['presupuestos', 'detalle', id] as const,
      queryFn: () => http(`/presupuestos/${id}`, { schema: presupuestoDetalleSchema }),
      staleTime: 60_000,
    })),
  });
