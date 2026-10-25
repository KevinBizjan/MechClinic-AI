import {
  type OrdenTrabajoDTO,
  type OtAltaInput,
  ordenTrabajoDetalleSchema,
  paginaOrdenesTrabajoSchema,
  paginaTurnosSchema,
  turnoSchema,
} from '@taller/shared';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { hoyEnElTaller } from '@/lib/fechas';
import { http } from '@/lib/http';

// Hooks de órdenes de trabajo (M5-P6, docs/02 §12): tablero y recepción. El detalle de OT y sus comandos
// suman sus propios hooks en el próximo paso de este hito.

/** Todo lo que todavía no se entregó ni se canceló: las 5 columnas del tablero (docs/requisitos/02 §2). */
const ESTADOS_ABIERTOS = 'PENDIENTE,EN_REPARACION,ESPERA_REPUESTOS,FINALIZADO';

const claves = {
  tablero: (mecanicoId: number | null) => ['ordenes', 'tablero', mecanicoId] as const,
  tableroTodos: ['ordenes', 'tablero'] as const,
  turno: (id: number) => ['ordenes', 'turno-de-ot', id] as const,
  turnosConfirmadosHoy: ['ordenes', 'turnos-confirmados-hoy'] as const,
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

/** Los turnos CONFIRMADO de hoy, para la recepción "Desde un turno" (dialogos/recepcion.png). */
export const useTurnosConfirmadosHoy = () =>
  useQuery({
    queryKey: claves.turnosConfirmadosHoy,
    queryFn: () => {
      const hoy = hoyEnElTaller();
      return http(`/turnos?desde=${hoy}&hasta=${hoy}&estado=CONFIRMADO&pageSize=100&orden=asc`, {
        schema: paginaTurnosSchema,
      });
    },
    select: (pagina) => pagina.data,
    refetchInterval: 60_000,
  });

/** Recepción del vehículo (ADMIN, dialogos/recepcion.png): si `turnoId` viene, el turno pasa a INGRESADO. */
export function useRecibirVehiculo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: OtAltaInput) =>
      http('/ordenes-trabajo', { method: 'POST', body: datos, schema: ordenTrabajoDetalleSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: claves.tableroTodos }),
  });
}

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
