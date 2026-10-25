import { type OrdenTrabajoDTO, paginaOrdenesTrabajoSchema, turnoSchema } from '@taller/shared';
import { useQueries, useQuery } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks de órdenes de trabajo (M5-P6, docs/02 §12). Por ahora, sólo lo que necesita el tablero; la recepción
// y el detalle de OT suman sus propios hooks en los próximos pasos.

/** Todo lo que todavía no se entregó ni se canceló: las 5 columnas del tablero (docs/requisitos/02 §2). */
const ESTADOS_ABIERTOS = 'PENDIENTE,EN_REPARACION,ESPERA_REPUESTOS,FINALIZADO';

const claves = {
  tablero: (mecanicoId: number | null) => ['ordenes', 'tablero', mecanicoId] as const,
  turno: (id: number) => ['ordenes', 'turno-de-ot', id] as const,
};

/** Las OTs abiertas del tablero; las columnas las agrupa la página por `estadoVisible` (ADR-017). */
export const useTableroDeOrdenes = (mecanicoId: number | null) =>
  useQuery({
    queryKey: claves.tablero(mecanicoId),
    queryFn: () =>
      http(
        `/ordenes-trabajo?estado=${ESTADOS_ABIERTOS}&pageSize=100${mecanicoId ? `&mecanicoId=${mecanicoId}` : ''}`,
        { schema: paginaOrdenesTrabajoSchema },
      ),
    select: (pagina) => pagina.data,
    refetchInterval: 60_000,
  });

/**
 * Qué OTs vinieron de un turno pre-reservado por el asistente (filtro "Con triaje IA"): no hay todavía un dato
 * propio en la OT, así que se mira el turno de origen (`turnoId`) y su `triajeId`. Una request por turno
 * distinto — el tablero de un taller tiene pocas decenas de OTs abiertas a la vez, nunca cientos.
 */
export function useTriajeDeOrdenes(ordenes: readonly OrdenTrabajoDTO[]): Set<number> {
  const turnoIds = [...new Set(ordenes.flatMap((ot) => (ot.turnoId !== null ? [ot.turnoId] : [])))];
  const resultados = useQueries({
    queries: turnoIds.map((id) => ({
      queryKey: claves.turno(id),
      queryFn: () => http(`/turnos/${id}`, { schema: turnoSchema }),
      staleTime: 5 * 60_000,
    })),
  });
  const conTriajePorTurno = new Map(turnoIds.map((id, i) => [id, resultados[i]?.data?.triajeId != null]));
  return new Set(
    ordenes.filter((ot) => ot.turnoId !== null && conTriajePorTurno.get(ot.turnoId)).map((ot) => ot.id),
  );
}
